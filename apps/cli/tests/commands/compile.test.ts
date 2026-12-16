import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { simpleGit } from "simple-git"

let tmpDir: string

beforeEach(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), "cli-compile-test-"))
  const git = simpleGit(tmpDir)
  await git.init(["--initial-branch=main"])
  await git.addConfig("user.name", "Test")
  await git.addConfig("user.email", "test@test.com")
  process.env["VAULT_PATH"] = tmpDir
  process.env["VAULT_AUTHOR_NAME"] = "Test"
  process.env["VAULT_AUTHOR_EMAIL"] = "test@test.com"

  const sourceId = "src_seeded000000"
  mkdirSync(join(tmpDir, "raw"), { recursive: true })
  mkdirSync(join(tmpDir, "system"), { recursive: true })
  writeFileSync(join(tmpDir, `raw/${sourceId}.md`), "# Seeded Article\n\nTest content.", "utf-8")
  writeFileSync(
    join(tmpDir, "system/sources.json"),
    JSON.stringify({
      [sourceId]: {
        contentHash: "seeded",
        rawPath: `raw/${sourceId}.md`,
        uri: "https://seed.com",
        createdAt: "2026-04-05T00:00:00Z",
      },
    }),
  )
  await git.add(["."])
  await git.commit("test.seed: pre-seeded raw file")
})

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true })
  delete process.env["VAULT_PATH"]
  delete process.env["VAULT_AUTHOR_NAME"]
  delete process.env["VAULT_AUTHOR_EMAIL"]
})

it("compile command writes a wiki page to the vault", async () => {
  const { runCompile } = await import("../../src/commands/compile")

  const result = await runCompile("src_seeded000000", "concept")

  expect(result.ok).toBe(true)
  if (result.ok) {
    expect(result.data.pageId).toMatch(/^pg_/)
    expect(result.data.vaultPath).toContain("wiki/concepts/")
    expect(result.data.title).toBeTruthy()
    expect(result.data.mode).toBe("passthrough")
  }
})
