import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { mkdtempSync, rmSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { simpleGit } from "simple-git"

let tmpDir: string

beforeEach(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), "cli-ingest-test-"))
  const git = simpleGit(tmpDir)
  await git.init(["--initial-branch=main"])
  await git.addConfig("user.name", "Test")
  await git.addConfig("user.email", "test@test.com")
  process.env["VAULT_PATH"] = tmpDir
  process.env["VAULT_AUTHOR_NAME"] = "Test"
  process.env["VAULT_AUTHOR_EMAIL"] = "test@test.com"
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      text: async () => "<html><body><h1>Test Page</h1><p>Content here.</p></body></html>",
    }),
  )
})

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true })
  delete process.env["VAULT_PATH"]
  delete process.env["VAULT_AUTHOR_NAME"]
  delete process.env["VAULT_AUTHOR_EMAIL"]
})

it("ingest command writes a raw file to the vault", async () => {
  const { runIngest } = await import("../../src/commands/ingest")

  const result = await runIngest("https://example.com")

  expect(result.ok).toBe(true)
  if (result.ok) {
    expect(result.data.sourceId).toMatch(/^src_/)
    expect(result.data.isDuplicate).toBe(false)
  }
})
