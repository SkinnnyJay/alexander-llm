import { randomUUID } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { simpleGit } from "simple-git"
import { afterEach, describe, expect, it } from "vitest"
import { GitVault } from "../src/git-vault"
import { makeTempGitRepo, type TempGitRepo } from "../src/test-utils/make-temp-git-repo"

let repo: TempGitRepo

afterEach(() => {
  repo?.cleanup()
})

function makeInput(i: number) {
  const now = new Date().toISOString()
  return {
    requestId: randomUUID(),
    requestedAt: now,
    actor: "cli" as const,
    payload: {
      pageId: `page-${i}`,
      pageKind: "concept" as const,
      vaultPath: `wiki/page-${i}.md`,
      content: `# Page ${i}\n\nContent ${i}\n`,
      message: `write page ${i}`,
      branch: "main",
    },
  }
}

describe("Vault write serialization", () => {
  it("concurrent writePage calls do not corrupt git", async () => {
    repo = await makeTempGitRepo("concurrent-write-")
    mkdirSync(join(repo.dir, "wiki"), { recursive: true })
    writeFileSync(join(repo.dir, "wiki", "seed.md"), "# Seed\n")
    const git = simpleGit(repo.dir)
    await git.add(".")
    await git.commit("initial")

    const vault = new GitVault(repo.dir)

    const writes = Array.from({ length: 8 }, (_, i) => vault.writePage(makeInput(i)))
    const results = await Promise.all(writes)

    const succeeded = results.filter((r) => r.ok)
    expect(succeeded.length).toBe(8)

    const log = await git.log()
    const writeCommits = log.all.filter((c) => c.message.startsWith("write page"))
    expect(writeCommits.length).toBe(8)
  })

  it("concurrent appendJournal calls all succeed", async () => {
    repo = await makeTempGitRepo("concurrent-journal-")
    mkdirSync(join(repo.dir, "system"), { recursive: true })
    writeFileSync(join(repo.dir, "system", "seed.md"), "# Seed\n")
    const git = simpleGit(repo.dir)
    await git.add(".")
    await git.commit("initial")

    const vault = new GitVault(repo.dir)

    const journals = Array.from({ length: 5 }, (_, i) =>
      vault.appendJournal({
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: "cli",
        payload: {
          entries: [
            {
              eventId: randomUUID(),
              eventKind: "test",
              entityId: `entity-${i}`,
              occurredAt: new Date().toISOString(),
              committedAt: new Date().toISOString(),
              commitHash: "pending",
              summary: `test event ${i}`,
              meta: {},
            },
          ],
        },
      }),
    )
    const results = await Promise.all(journals)
    const succeeded = results.filter((r) => r.ok)
    expect(succeeded.length).toBe(5)
  })
})
