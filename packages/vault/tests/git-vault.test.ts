import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { GitVault } from "../src/git-vault"
import { makeTempGitRepo, type TempGitRepo } from "../src/test-utils/make-temp-git-repo"

let repo: TempGitRepo
let vault: GitVault

beforeEach(async () => {
  repo = await makeTempGitRepo("vault-test-")
  vault = new GitVault(repo.dir)
})

afterEach(() => {
  repo.cleanup()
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
      expect(result.data.isDuplicate).toBe(false)
    }
  })

  it("returns isDuplicate=true on second write with same contentHash (cross-run dedup)", async () => {
    const payload = {
      content: "# Dedup Test",
      contentHash: "dedup_hash_xyz",
      sourceId: "src_dedup_hash_xyz",
      uri: "https://example.com/dedup",
      message: "intake.normalize: dedup test",
      branch: "main",
    }

    const first = await vault.writeRaw({
      requestId: "00000000-0000-0000-0000-000000000010",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload,
    })
    expect(first.ok).toBe(true)
    if (first.ok) expect(first.data.isDuplicate).toBe(false)

    // Simulate a fresh process run: create a new GitVault instance (no in-memory seenHashes)
    const vault2 = new GitVault(repo.dir)
    const second = await vault2.writeRaw({
      requestId: "00000000-0000-0000-0000-000000000011",
      requestedAt: "2026-04-05T00:01:00Z",
      actor: "cli",
      payload,
    })

    expect(second.ok).toBe(true)
    if (second.ok) {
      expect(second.data.isDuplicate).toBe(true)
      expect(second.data.commitHash).toBe("")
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
