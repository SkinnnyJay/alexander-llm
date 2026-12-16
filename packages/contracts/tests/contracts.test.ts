import { describe, expect, it } from "vitest"
import { z } from "zod"
import {
  FileDiffSchema,
  JournalEntrySchema,
  ReadRawInputSchema,
  ServiceInputSchema,
  ServiceOutputSchema,
  WriteRawInputSchema,
} from "../src/index"

describe("ServiceInputSchema", () => {
  it("wraps a payload in an envelope", () => {
    const schema = ServiceInputSchema(z.object({ uri: z.string() }))
    const result = schema.safeParse({
      requestId: "550e8400-e29b-41d4-a716-446655440000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: { uri: "https://example.com" },
    })
    expect(result.success).toBe(true)
  })

  it("rejects unknown actor", () => {
    const schema = ServiceInputSchema(z.object({ uri: z.string() }))
    const result = schema.safeParse({
      requestId: "550e8400-e29b-41d4-a716-446655440000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "unknown",
      payload: { uri: "https://example.com" },
    })
    expect(result.success).toBe(false)
  })
})

describe("ServiceOutputSchema", () => {
  it("wraps success data", () => {
    const schema = ServiceOutputSchema(z.object({ pageId: z.string() }))
    const result = schema.safeParse({
      ok: true,
      data: { pageId: "pg_abc" },
      requestId: "550e8400-e29b-41d4-a716-446655440000",
      respondedAt: "2026-04-05T00:00:01Z",
      durationMs: 42,
    })
    expect(result.success).toBe(true)
  })

  it("wraps error", () => {
    const schema = ServiceOutputSchema(z.object({ pageId: z.string() }))
    const result = schema.safeParse({
      ok: false,
      error: { code: "COMPILE_FAILED", kind: "infra", message: "oops" },
      requestId: "550e8400-e29b-41d4-a716-446655440000",
      respondedAt: "2026-04-05T00:00:01Z",
      durationMs: 5,
    })
    expect(result.success).toBe(true)
  })
})

describe("JournalEntrySchema", () => {
  it("parses a valid entry", () => {
    const result = JournalEntrySchema.safeParse({
      eventId: "550e8400-e29b-41d4-a716-446655440000",
      eventKind: "intake.normalize",
      entityId: "src_a1b2c3",
      occurredAt: "2026-04-05T00:00:00Z",
      committedAt: "2026-04-05T00:00:01Z",
      summary: "normalized URL",
    })
    expect(result.success).toBe(true)
  })
})

describe("WriteRawInputSchema", () => {
  it("parses valid write-raw input", () => {
    const result = WriteRawInputSchema.safeParse({
      requestId: "550e8400-e29b-41d4-a716-446655440000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: {
        content: "# hello",
        contentHash: "abc123",
        sourceId: "src_abc123456789",
        uri: "https://example.com",
        message: "intake.normalize(src_abc123456789): URL → markdown",
        branch: "main",
      },
    })
    expect(result.success).toBe(true)
  })
})

describe("ReadRawInputSchema", () => {
  it("parses read-raw input", () => {
    const result = ReadRawInputSchema.safeParse({
      requestId: "550e8400-e29b-41d4-a716-446655440000",
      requestedAt: "2026-04-05T00:00:00Z",
      actor: "cli",
      payload: { sourceId: "src_abc" },
    })
    expect(result.success).toBe(true)
  })
})

describe("FileDiffSchema", () => {
  it("parses a file diff", () => {
    const result = FileDiffSchema.safeParse({
      vaultPath: "raw/x.md",
      status: "modified",
      additions: 1,
      deletions: 0,
      patch: "@@ -0,0 +1 @@\n+x",
    })
    expect(result.success).toBe(true)
  })
})
