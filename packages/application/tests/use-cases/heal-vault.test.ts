import { describe, expect, it, vi } from "vitest"
import { makeErrEnvelope, makeOkEnvelope, makeVaultMock } from "../../src/test-utils"
import { healVault } from "../../src/use-cases/heal-vault"

function makeInput() {
  return {
    requestId: "00000000-0000-0000-0000-000000000000",
    requestedAt: "2026-07-28T00:00:00Z",
    actor: "cli" as const,
    payload: {},
  }
}

describe("healVault", () => {
  it("reports alreadyOk when all skeleton files exist", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(makeOkEnvelope({ content: "exists", vaultPath: "system/index.md" })),
    })

    const r = await healVault(makeInput(), { vault })

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.repairs).toHaveLength(0)
      expect(r.data.alreadyOk).toContain("system/index.md")
      expect(r.data.alreadyOk).toContain("system/journal.jsonl")
      expect(r.data.alreadyOk).toContain("system/sources.json")
    }
  })

  it("creates missing skeleton files", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeErrEnvelope({ code: "VAULT_READ_FAILED", kind: "infra", message: "not found" }),
        ),
      writeRaw: vi
        .fn()
        .mockResolvedValue(makeOkEnvelope({ commitHash: "abc123", vaultPath: "system/index.md" })),
    })

    const r = await healVault(makeInput(), { vault })

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.repairs.length).toBeGreaterThan(0)
      expect(r.data.repairs[0]!.action).toBe("created")
      expect(r.data.alreadyOk).toHaveLength(0)
    }
    expect(vault.writeRaw).toHaveBeenCalled()
  })

  it("reports failures when writes fail", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeErrEnvelope({ code: "VAULT_READ_FAILED", kind: "infra", message: "not found" }),
        ),
      writeRaw: vi
        .fn()
        .mockResolvedValue(
          makeErrEnvelope({ code: "VAULT_WRITE_FAILED", kind: "infra", message: "disk full" }),
        ),
    })

    const r = await healVault(makeInput(), { vault })

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.repairs.length).toBeGreaterThan(0)
      expect(r.data.repairs[0]!.action).toContain("failed")
    }
  })
})
