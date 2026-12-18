import { spawn } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { acquireVaultFileLock } from "../src/file-lock"

const PROCESSES = 6
const ROUNDS = 400

let dir = ""

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
  dir = ""
})

function makeVault(): string {
  dir = mkdtempSync(join(tmpdir(), "file-lock-"))
  mkdirSync(join(dir, ".git"))
  return dir
}

const HOLDER = `
import { closeSync, openSync, unlinkSync } from "node:fs"
import { join } from "node:path"
import { acquireVaultFileLock } from ${JSON.stringify(join(__dirname, "../src/file-lock.ts"))}
const [vault, rounds] = process.argv.slice(1)
const marker = join(vault, "holder")
let violations = 0
for (let i = 0; i < Number(rounds); i++) {
  const release = await acquireVaultFileLock(vault)
  try {
    closeSync(openSync(marker, "wx"))
  } catch {
    violations++
  }
  await new Promise((resolve) => setImmediate(resolve))
  try {
    unlinkSync(marker)
  } catch {}
  release()
}
console.log(violations)
`

function runHolder(vault: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", HOLDER, vault, String(ROUNDS)],
      { cwd: join(__dirname, "../../.."), stdio: ["ignore", "pipe", "inherit"] },
    )
    let out = ""
    child.stdout.on("data", (d) => {
      out += d
    })
    child.on("error", reject)
    child.on("close", () => resolve(Number.parseInt(out.trim(), 10)))
  })
}

describe("vault file lock", () => {
  it("lets one process hold the lock at a time", async () => {
    const vault = makeVault()
    const violations = await Promise.all(Array.from({ length: PROCESSES }, () => runHolder(vault)))
    expect(violations).toEqual(Array(PROCESSES).fill(0))
  }, 60_000)

  it("does not remove a lock it no longer owns on release", async () => {
    const vault = makeVault()
    const lock = join(vault, ".git", "compendium-write.lock")
    const release = await acquireVaultFileLock(vault)
    writeFileSync(lock, `${process.pid}:someone-else`)
    release()
    expect(existsSync(lock)).toBe(true)
  })

  it("takes over a lock whose owner is gone", async () => {
    const vault = makeVault()
    const lock = join(vault, ".git", "compendium-write.lock")
    writeFileSync(lock, "2147483646:dead")
    const release = await acquireVaultFileLock(vault)
    expect(existsSync(lock)).toBe(true)
    release()
    expect(existsSync(lock)).toBe(false)
  })
})
