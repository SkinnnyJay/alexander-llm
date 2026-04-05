import { describe, it, expect, vi } from "vitest"
import { ingestSource } from "../../src/use-cases/ingest-source"
import type { IntakePort, VaultPort } from "../../src/ports"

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

const mockIntakePort = (overrides?: Partial<IntakePort>): IntakePort => ({
  normalizeSource: vi.fn().mockResolvedValue({
    ok: true,
    data: {
      sourceId: "src_a1b2c3d4e5f6",
      contentHash: "a1b2c3d4e5f6",
      rawPath: "raw/src_a1b2c3d4e5f6.md",
      commitHash: "abc123",
      isDuplicate: false,
      suggestedPageKind: "concept",
    },
    requestId: "00000000-0000-0000-0000-000000000001",
    respondedAt: "2026-04-05T00:00:01Z",
    durationMs: 100,
  }),
  ...overrides,
})

describe("ingestSource", () => {
  it("calls intake and returns sourceId on success", async () => {
    const vault = mockVaultPort()
    const intake = mockIntakePort()

    const result = await ingestSource(
      {
        requestId: "00000000-0000-0000-0000-000000000000",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { uri: "https://example.com", priority: "normal" },
      },
      { vault, intake },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.sourceId).toBe("src_a1b2c3d4e5f6")
      expect(result.data.isDuplicate).toBe(false)
    }
    expect(intake.normalizeSource).toHaveBeenCalledOnce()
  })

  it("returns error when intake fails", async () => {
    const vault = mockVaultPort()
    const intake = mockIntakePort({
      normalizeSource: vi.fn().mockResolvedValue({
        ok: false,
        error: { code: "INTAKE_FETCH_FAILED", kind: "infra", message: "timeout" },
        requestId: "00000000-0000-0000-0000-000000000001",
        respondedAt: "2026-04-05T00:00:01Z",
        durationMs: 5000,
      }),
    })

    const result = await ingestSource(
      {
        requestId: "00000000-0000-0000-0000-000000000000",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { uri: "https://example.com", priority: "normal" },
      },
      { vault, intake },
    )

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.code).toBe("INTAKE_FETCH_FAILED")
    }
  })
})
