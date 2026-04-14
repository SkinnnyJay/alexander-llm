import { describe, it, expect, vi } from "vitest"
import { compileInboxBatch } from "../../src/use-cases/compile-inbox-batch"
import { INBOX_MANIFEST_PAGE_ID, INBOX_MANIFEST_PATH } from "../../src/use-cases/ingest-batch"
import type { ProcessingPort, VaultPort } from "../../src/ports"

const mockVaultPort = (): VaultPort => ({
  readRaw: vi.fn(),
  readPage: vi.fn(),
  writeRaw: vi.fn(),
  writePage: vi.fn(),
  appendJournal: vi.fn(),
  branch: vi.fn(),
  merge: vi.fn(),
  diff: vi.fn(),
})

const mockProcessingPort = (): ProcessingPort => ({
  compilePage: vi.fn().mockResolvedValue({
    ok: true,
    data: {
      pageId: "pg_abc123",
      vaultPath: "wiki/concepts/pg_abc123.md",
      commitHash: "def456",
      claimIds: [],
      backlinks: [],
      indexUpdated: true,
      logUpdated: true,
    },
    requestId: "00000000-0000-0000-0000-000000000001",
    respondedAt: "2026-04-05T00:00:01Z",
    durationMs: 200,
  }),
  verifyPage: vi.fn(),
})

describe("compileInboxBatch", () => {
  it("compiles unique sourceIds from manifest (done + skipped)", async () => {
    const vault = mockVaultPort()
    const processing = mockProcessingPort()
    const manifest = {
      version: 1 as const,
      updatedAt: "2026-04-05T00:00:00Z",
      entries: {
        "/a.pdf": {
          status: "done" as const,
          sourceId: "src_one",
          updatedAt: "2026-04-05T00:00:00Z",
        },
        "/b.pdf": {
          status: "skipped" as const,
          sourceId: "src_two",
          updatedAt: "2026-04-05T00:00:00Z",
        },
        "/c.pdf": {
          status: "error" as const,
          sourceId: "src_bad",
          message: "nope",
          updatedAt: "2026-04-05T00:00:00Z",
        },
      },
    }
    vi.mocked(vault.readPage).mockResolvedValue({
      ok: true,
      data: { content: JSON.stringify(manifest, null, 2), vaultPath: INBOX_MANIFEST_PATH },
      requestId: "r1",
      respondedAt: "2026-04-05T00:00:00Z",
      durationMs: 1,
    })

    const r = await compileInboxBatch(
      {
        requestId: "00000000-0000-0000-0000-000000000000",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { pageKind: "concept", branch: "main", includeSkipped: true },
      },
      { vault, processing },
    )

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.total).toBe(2)
      expect(r.data.compiled).toBe(2)
      expect(r.data.failed).toBe(0)
    }
    expect(vault.readPage).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: { pageId: INBOX_MANIFEST_PAGE_ID, vaultPath: INBOX_MANIFEST_PATH },
      }),
    )
    expect(processing.compilePage).toHaveBeenCalledTimes(2)
  })

  it("excludes skipped when includeSkipped is false", async () => {
    const vault = mockVaultPort()
    const processing = mockProcessingPort()
    const manifest = {
      version: 1 as const,
      updatedAt: "2026-04-05T00:00:00Z",
      entries: {
        "/a.pdf": { status: "done" as const, sourceId: "src_one", updatedAt: "2026-04-05T00:00:00Z" },
        "/b.pdf": { status: "skipped" as const, sourceId: "src_two", updatedAt: "2026-04-05T00:00:00Z" },
      },
    }
    vi.mocked(vault.readPage).mockResolvedValue({
      ok: true,
      data: { content: JSON.stringify(manifest), vaultPath: INBOX_MANIFEST_PATH },
      requestId: "r1",
      respondedAt: "2026-04-05T00:00:00Z",
      durationMs: 1,
    })

    const r = await compileInboxBatch(
      {
        requestId: "00000000-0000-0000-0000-000000000000",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { pageKind: "concept", branch: "main", includeSkipped: false },
      },
      { vault, processing },
    )

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.total).toBe(1)
      expect(processing.compilePage).toHaveBeenCalledOnce()
    }
  })
})
