import { describe, it, expect, vi } from "vitest"
import { Processing } from "../src/processing"
import type { VaultPort } from "@alexander-llm/application"
import { randomUUID } from "crypto"
import { createError } from "@alexander-llm/errors"

const mockVault = (): VaultPort => ({
  readRaw: vi.fn().mockResolvedValue({
    ok: true,
    data: { content: "# Hello World\n\nThis is a test article about LLM wikis.", rawPath: "raw/src_test.md" },
    requestId: randomUUID(),
    respondedAt: "2026-04-05T00:00:00Z",
    durationMs: 1,
  }),
  readPage: vi.fn().mockResolvedValue({
    ok: false,
    error: createError("VAULT_READ_FAILED", "infra", "no system/index.md yet"),
    requestId: randomUUID(),
    respondedAt: "2026-04-05T00:00:00Z",
    durationMs: 0,
  }),
  writeRaw: vi.fn(),
  writePage: vi.fn().mockResolvedValue({
    ok: true,
    data: {
      commitHash: "abc123deadbeef0000000000000000000000000000",
      vaultPath: "wiki/concepts/pg_test.md",
    },
    requestId: randomUUID(),
    respondedAt: "2026-04-05T00:00:01Z",
    durationMs: 10,
  }),
  appendJournal: vi.fn().mockResolvedValue({
    ok: true,
    data: { commitHash: "def456", entriesWritten: 1 },
    requestId: randomUUID(),
    respondedAt: "2026-04-05T00:00:02Z",
    durationMs: 5,
  }),
  branch: vi.fn(),
  merge: vi.fn(),
  diff: vi.fn(),
})

vi.mock("../src/compilers/concept", () => ({
  compileConceptPage: vi.fn().mockResolvedValue({
    title: "LLM Wiki",
    content: "# LLM Wiki\n\nA compiled concept page.",
    claimIds: [],
  }),
}))

describe("Processing.compilePage", () => {
  it("reads raw, compiles, writes page, appends journal", async () => {
    const vault = mockVault()
    const processing = new Processing(vault)

    const result = await processing.compilePage({
      requestId: randomUUID(),
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: {
        sourceId: "src_test000000",
        pageKind: "concept",
        branch: "main",
        force: false,
      },
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.pageId).toMatch(/^pg_/)
      expect(result.data.vaultPath).toContain("wiki/concepts/")
      expect(result.data.indexUpdated).toBe(true)
    }

    expect(vault.readRaw).toHaveBeenCalledOnce()
    expect(vault.writePage).toHaveBeenCalledTimes(2)
    expect(vault.appendJournal).toHaveBeenCalledOnce()
  })
})

describe("Processing — golden file test", () => {
  it("compileConceptPage output matches expected frontmatter structure", async () => {
    const { compileConceptPage } = await vi.importActual<typeof import("../src/compilers/concept")>(
      "../src/compilers/concept",
    )
    const rawContent = "# LLM Wiki\n\nThis article describes LLM-maintained wikis."

    const result = await compileConceptPage(rawContent, "src_test000000")

    expect(result.title).toBe("LLM Wiki")
    expect(result.content).toContain("# LLM Wiki")
    expect(result.claimIds).toEqual([])
    expect(result.content).toMatch(/^# LLM Wiki/m)
  })
})
