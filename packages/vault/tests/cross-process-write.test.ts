import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { simpleGit } from "simple-git"
import { afterEach, describe, expect, it } from "vitest"
import { makeTempGitRepo, type TempGitRepo } from "../src/test-utils/make-temp-git-repo"

let repo: TempGitRepo

afterEach(() => {
  repo?.cleanup()
})

const WRITER = `
import { randomUUID } from "node:crypto"
import { GitVault } from ${JSON.stringify(join(__dirname, "../src/git-vault.ts"))}
const [dir, tag] = process.argv.slice(1)
const vault = new GitVault(dir)
let failed = 0
for (let i = 0; i < 8; i++) {
  const r = await vault.writePage({
    requestId: randomUUID(), requestedAt: new Date().toISOString(), actor: "cli",
    payload: { pageId: tag + i, pageKind: "concept", vaultPath: "wiki/" + tag + i + ".md",
      content: "# " + tag + i + "\\n", message: "w " + tag + i, branch: "main" },
  })
  if (!r.ok) failed++
}
console.log(failed)
`

function runWriter(script: string, dir: string, tag: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", script, dir, tag],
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

describe("Vault write lock across processes", () => {
  it("two processes writing the same vault all succeed", async () => {
    repo = await makeTempGitRepo("cross-process-")
    mkdirSync(join(repo.dir, "wiki"), { recursive: true })
    writeFileSync(join(repo.dir, "wiki", "seed.md"), "# Seed\n")
    const git = simpleGit(repo.dir)
    await git.add(".")
    await git.commit("initial")

    const [failedA, failedB] = await Promise.all([
      runWriter(WRITER, repo.dir, "A"),
      runWriter(WRITER, repo.dir, "B"),
    ])

    expect(failedA).toBe(0)
    expect(failedB).toBe(0)
    expect((await git.log()).all.filter((c) => c.message.startsWith("w "))).toHaveLength(16)
    expect((await git.status()).isClean()).toBe(true)
  }, 60_000)
})
