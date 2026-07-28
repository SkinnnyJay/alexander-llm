import { describe, it, expect, vi, beforeEach } from "vitest"
import { Intake } from "../src/intake"
import type { VaultPort } from "@alexander-llm/application"

const mockVault = (): VaultPort => ({
  readRaw: vi.fn(),
  readPage: vi.fn(),
  writeRaw: vi.fn().mockResolvedValue({
    ok: true,
    data: {
      commitHash: "abc123deadbeef0000000000000000000000000000",
      vaultPath: "raw/src_test0000000.md",
    },
    requestId: "00000000-0000-0000-0000-000000000001",
    respondedAt: "2026-04-05T00:00:01Z",
    durationMs: 10,
  }),
  writePage: vi.fn(),
  appendJournal: vi.fn().mockResolvedValue({
    ok: true,
    data: { commitHash: "def456", entriesWritten: 1 },
    requestId: "x",
    respondedAt: "2026-04-05T00:00:02Z",
    durationMs: 5,
  }),
  branch: vi.fn(),
  merge: vi.fn(),
  diff: vi.fn(),
})

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      text: async () => "<html><body><h1>Hello World</h1><p>Test content.</p></body></html>",
    }),
  )
})

describe("Intake.normalizeSource", () => {
  it("fetches a URL, normalizes to markdown, and calls vault.writeRaw", async () => {
    const vault = mockVault()
    const intake = new Intake(vault)

    const result = await intake.normalizeSource({
      requestId: "00000000-0000-0000-0000-000000000000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: { uri: "https://example.com", priority: "normal" },
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.sourceId).toMatch(/^src_/)
      expect(result.data.isDuplicate).toBe(false)
      expect(result.data.suggestedPageKind).toBe("concept")
    }
    expect(vault.writeRaw).toHaveBeenCalledOnce()
    expect(vault.appendJournal).toHaveBeenCalledOnce()
  })

  it("returns isDuplicate: true if vault.writeRaw sees the same contentHash", async () => {
    const vault = mockVault()
    const intake = new Intake(vault)

    await intake.normalizeSource({
      requestId: "00000000-0000-0000-0000-000000000000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: { uri: "https://example.com", priority: "normal" },
    })

    const result = await intake.normalizeSource({
      requestId: "00000000-0000-0000-0000-000000000001",
      requestedAt: "2026-04-05T00:00:01Z",
      actor: "cli",
      payload: { uri: "https://example.com", priority: "normal" },
    })

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.isDuplicate).toBe(true)
  })
})
