import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

const SCRIPT = fileURLToPath(new URL("../../../scripts/vault-backup.sh", import.meta.url))
const base = mkdtempSync(join(tmpdir(), "vault-backup-"))
const vault = join(base, "vault")
mkdirSync(vault)
mkdirSync(join(base, "backups"))
const env = { PATH: process.env.PATH ?? "", HOME: base, VAULT_PATH: "vault" }
const git = (...args: string[]) =>
  execFileSync(
    "git",
    ["-C", vault, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { env },
  )
git("init", "-q")
git("commit", "-q", "--allow-empty", "-m", "init")

afterAll(() => rmSync(base, { recursive: true, force: true }))

const bundles = (dir: string) => readdirSync(dir).filter((f) => f.endsWith(".bundle"))

describe("vault-backup.sh", () => {
  it("resolves a relative output directory from the caller's directory, not the vault", () => {
    execFileSync("bash", [SCRIPT, "backups"], { cwd: base, env })
    expect(bundles(join(base, "backups"))).toHaveLength(1)
    expect(bundles(vault)).toHaveLength(0)
  })

  it("writes to the caller's directory by default", () => {
    execFileSync("bash", [SCRIPT], { cwd: base, env })
    expect(bundles(base)).toHaveLength(1)
    expect(bundles(vault)).toHaveLength(0)
  })
})
