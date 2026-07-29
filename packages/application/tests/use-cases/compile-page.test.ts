import { describe, it, expect, vi } from "vitest"
import { compilePage } from "../../src/use-cases/compile-page"
import { makeVaultMock } from "../../src/test-utils"
import type { ProcessingPort } from "../../src/ports"

const mockProcessingPort = (): ProcessingPort => ({
  compilePage: vi.fn().mockResolvedValue({
    ok: true,
    data: {
      pageId: "pg_abc123",
      title: "Example",
      vaultPath: "wiki/concepts/pg_abc123.md",
      commitHash: "def456",
      claimIds: [],
      backlinks: [],
      indexUpdated: true,
      logUpdated: true,
      mode: "passthrough",
    },
    requestId: "00000000-0000-0000-0000-000000000001",
    respondedAt: "2026-04-05T00:00:01Z",
    durationMs: 200,
  }),
  verifyPage: vi.fn(),
})

describe("compilePage", () => {
  it("calls processing and returns pageId on success", async () => {
    const vault = makeVaultMock()
    const processing = mockProcessingPort()

    const result = await compilePage(
      {
        requestId: "00000000-0000-0000-0000-000000000000",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { sourceId: "src_a1b2c3d4e5f6", pageKind: "concept", branch: "main", force: false },
      },
      { vault, processing },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.pageId).toBe("pg_abc123")
    }
    expect(processing.compilePage).toHaveBeenCalledOnce()
  })

  it("propagates error when processing fails", async () => {
    const vault = makeVaultMock()
    const processing: ProcessingPort = {
      compilePage: vi.fn().mockResolvedValue({
        ok: false,
        error: { code: "PROCESSING_FAILED", kind: "infra", message: "compiler error" },
        requestId: "00000000-0000-0000-0000-000000000001",
        respondedAt: "2026-04-05T00:00:01Z",
        durationMs: 50,
      }),
      verifyPage: vi.fn(),
    }

    const result = await compilePage(
      {
        requestId: "00000000-0000-0000-0000-000000000000",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { sourceId: "src_a1b2c3d4e5f6", pageKind: "concept", branch: "main", force: false },
      },
      { vault, processing },
    )

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe("PROCESSING_FAILED")
    }
  })
})
