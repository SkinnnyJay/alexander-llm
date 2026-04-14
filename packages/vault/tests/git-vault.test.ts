import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { mkdtempSync, rmSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { GitVault } from "../src/git-vault"
import { simpleGit } from "simple-git"

let tmpDir: string
let vault: GitVault

beforeEach(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), "vault-test-"))
  const git = simpleGit(tmpDir)
  await git.init()
  await git.addConfig("user.name", "Test")
  await git.addConfig("user.email", "test@test.com")
  vault = new GitVault(tmpDir)
})

afterEach(() => {
  rmSync(tmpDir, { recursive: true, force: true })
})

describe("GitVault.writeRaw", () => {
  it("writes a raw file and produces a git commit", async () => {
    const result = await vault.writeRaw({
      requestId: "00000000-0000-0000-0000-000000000000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: {
        content: "# Hello World",
        contentHash: "abc123def456",
        sourceId: "src_abc123def456",
        uri: "https://example.com",
        message: "intake.normalize(src_abc123def456): URL → markdown",
        branch: "main",
      },
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.vaultPath).toBe("raw/src_abc123def456.md")
      expect(result.data.commitHash).toMatch(/^[a-f0-9]{40}$/)
    }
  })
})

describe("GitVault.readRaw", () => {
  it("reads back the file written by writeRaw", async () => {
    await vault.writeRaw({
      requestId: "00000000-0000-0000-0000-000000000000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: {
        content: "# Hello",
        contentHash: "abc123",
        sourceId: "src_abc123000000",
        uri: "https://example.com",
        message: "intake.normalize(src_abc123000000): test",
        branch: "main",
      },
    })

    const result = await vault.readRaw({
      requestId: "00000000-0000-0000-0000-000000000001",
      requestedAt: "2026-04-05T00:00:01Z",
      actor: "cli",
      payload: { sourceId: "src_abc123000000" },
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.content).toBe("# Hello")
    }
  })
})

describe("GitVault.appendJournal", () => {
  it("appends NDJSON entries and commits", async () => {
    await vault.writeRaw({
      requestId: "00000000-0000-0000-0000-000000000000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: {
        content: "# Seed",
        contentHash: "seed",
        sourceId: "src_seed000000000",
        uri: "https://example.com",
        message: "intake.normalize(src_seed000000000): seed",
        branch: "main",
      },
    })

    const result = await vault.appendJournal({
      requestId: "00000000-0000-0000-0000-000000000001",
      requestedAt: "2026-04-05T00:00:01Z",
      actor: "cli",
      payload: {
        entries: [
          {
            eventId: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
            eventKind: "intake.normalize",
            entityId: "src_seed000000000",
            occurredAt: "2026-04-05T00:00:00Z",
            committedAt: "2026-04-05T00:00:01Z",
            summary: "test entry",
          },
        ],
      },
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.entriesWritten).toBe(1)
    }
  })
})

describe("GitVault policy", () => {
  it("rejects writePage outside allowed vault prefixes", async () => {
    const result = await vault.writePage({
      requestId: "00000000-0000-0000-0000-000000000099",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: {
        pageId: "evil",
        pageKind: "concept",
        vaultPath: "outside/wiki.md",
        content: "nope",
        message: "bad",
        branch: "main",
      },
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe("POLICY_DENIED")
  })
})
