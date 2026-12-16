import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { IntakePort } from "../../src/ports"
import { makeErrEnvelope, makeOkEnvelope, makeVaultMock } from "../../src/test-utils"
import { ingestBatch } from "../../src/use-cases/ingest-batch"

const OK_NORMALIZE = makeOkEnvelope({
  sourceId: "src_aabbccdd",
  contentHash: "aabbccdd",
  rawPath: "raw/src_aabbccdd.md",
  commitHash: "abc123",
  isDuplicate: false,
  suggestedPageKind: "concept" as const,
})

const MANIFEST_ERR = makeErrEnvelope({ code: "NOT_FOUND", kind: "domain", message: "no manifest" })
const MANIFEST_OK = makeOkEnvelope({
  commitHash: "abc123",
  vaultPath: "system/inbox-manifest.json",
})

function makeIntakeMock(overrides?: Partial<IntakePort>): IntakePort {
  return {
    normalizeSource: vi.fn().mockResolvedValue(OK_NORMALIZE),
    ...overrides,
  }
}

const BASE_INPUT = {
  requestId: "00000000-0000-0000-0000-000000000000",
  requestedAt: "2026-04-05T00:00:00Z",
  actor: "cli" as const,
}

describe("ingestBatch", () => {
  let tmpDir: string

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "ingest-batch-test-"))
    writeFileSync(join(tmpDir, "a.md"), "# A")
    writeFileSync(join(tmpDir, "b.md"), "# B")
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it("processes all files when intake succeeds", async () => {
    const vault = makeVaultMock({
      readPage: vi.fn().mockResolvedValue(MANIFEST_ERR),
      writePage: vi.fn().mockResolvedValue(MANIFEST_OK),
    })
    const intake = makeIntakeMock()

    const result = await ingestBatch(
      { ...BASE_INPUT, payload: { directory: tmpDir, extensions: [".md"] } },
      { vault, intake },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.processed).toBe(2)
      expect(result.data.skipped).toBe(0)
      expect(result.data.errors).toHaveLength(0)
      expect(result.data.sourceIds).toHaveLength(2)
    }
  })

  it("records partial failure when intake errors on one file", async () => {
    let callCount = 0
    const vault = makeVaultMock({
      readPage: vi.fn().mockResolvedValue(MANIFEST_ERR),
      writePage: vi.fn().mockResolvedValue(MANIFEST_OK),
    })
    const intake: IntakePort = {
      normalizeSource: vi.fn().mockImplementation(() => {
        callCount++
        if (callCount === 1) return Promise.resolve(OK_NORMALIZE)
        return Promise.resolve(
          makeErrEnvelope({
            code: "INTAKE_FETCH_FAILED",
            kind: "infra",
            message: "fetch error on file 2",
          }),
        )
      }),
    }

    const result = await ingestBatch(
      { ...BASE_INPUT, payload: { directory: tmpDir, extensions: [".md"] } },
      { vault, intake },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.processed).toBe(1)
      expect(result.data.errors).toHaveLength(1)
      expect(result.data.errors[0]!.message).toBe("fetch error on file 2")
    }
  })

  it("checks each path again just before reading it", async () => {
    const vault = makeVaultMock({
      readPage: vi.fn().mockResolvedValue(MANIFEST_ERR),
      writePage: vi.fn().mockResolvedValue(MANIFEST_OK),
    })
    // Stands for a file swapped for an outward symlink while an earlier file was being read.
    let swapped = false
    const read: string[] = []
    const intake = makeIntakeMock({
      normalizeSource: vi.fn().mockImplementation((input: { payload: { uri: string } }) => {
        read.push(input.payload.uri)
        swapped = true
        return Promise.resolve(OK_NORMALIZE)
      }),
    })

    const result = await ingestBatch(
      { ...BASE_INPUT, payload: { directory: tmpDir, extensions: [".md"] } },
      { vault, intake },
      undefined,
      { isPathAllowed: (path) => !(swapped && path.endsWith(".md")) },
    )

    expect(read).toHaveLength(1)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.errors).toHaveLength(1)
  })
})
