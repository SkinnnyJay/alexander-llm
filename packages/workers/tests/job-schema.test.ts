import {
  CompileJobMessageSchema,
  IngestJobMessageSchema,
  JobMessageSchema,
} from "@alexander-llm/contracts"
import { describe, expect, it } from "vitest"
import { z } from "zod"
import { buildCompileJobData, buildIngestJobData } from "../src/job-builder"

describe("JobMessageSchema", () => {
  it("requires schemaVersion field", () => {
    const TestSchema = JobMessageSchema(z.object({ foo: z.string() }))
    const result = TestSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      queue: "test",
      schemaVersion: 1,
      enqueuedAt: "2026-07-28T00:00:00.000Z",
      actor: "cli",
      payload: { foo: "bar" },
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.schemaVersion).toBe(1)
    }
  })

  it("defaults schemaVersion to 1", () => {
    const TestSchema = JobMessageSchema(z.object({ foo: z.string() }))
    const result = TestSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      queue: "test",
      enqueuedAt: "2026-07-28T00:00:00.000Z",
      actor: "cli",
      payload: { foo: "bar" },
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.schemaVersion).toBe(1)
    }
  })

  it("rejects non-integer schemaVersion", () => {
    const TestSchema = JobMessageSchema(z.object({ foo: z.string() }))
    const result = TestSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      queue: "test",
      schemaVersion: 1.5,
      enqueuedAt: "2026-07-28T00:00:00.000Z",
      actor: "cli",
      payload: { foo: "bar" },
    })
    expect(result.success).toBe(false)
  })
})

describe("IngestJobMessageSchema", () => {
  it("validates a well-formed ingest job", () => {
    const result = IngestJobMessageSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      queue: "compendium:ingest",
      schemaVersion: 1,
      enqueuedAt: "2026-07-28T00:00:00.000Z",
      actor: "mcp",
      payload: { uri: "https://example.com/doc.pdf", priority: "normal" },
    })
    expect(result.success).toBe(true)
  })
})

describe("CompileJobMessageSchema", () => {
  it("validates a well-formed compile job", () => {
    const result = CompileJobMessageSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      queue: "compendium:compile",
      schemaVersion: 1,
      enqueuedAt: "2026-07-28T00:00:00.000Z",
      actor: "cli",
      payload: { sourceId: "src_abc123def456", pageKind: "concept", branch: "main" },
    })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.payload).not.toHaveProperty("force")
  })

  it("rejects invalid pageKind", () => {
    const result = CompileJobMessageSchema.safeParse({
      jobId: "550e8400-e29b-41d4-a716-446655440000",
      queue: "compendium:compile",
      schemaVersion: 1,
      enqueuedAt: "2026-07-28T00:00:00.000Z",
      actor: "cli",
      payload: { sourceId: "src_abc123", pageKind: "invalid", branch: "main" },
    })
    expect(result.success).toBe(false)
  })
})

describe("buildCompileJobData", () => {
  it("produces a valid CompileJobMessage", () => {
    const data = buildCompileJobData({
      sourceId: "src_test123",
      pageKind: "concept",
      branch: "main",
    })
    const result = CompileJobMessageSchema.safeParse(data)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.schemaVersion).toBe(1)
      expect(result.data.queue).toBe("compendium:compile")
      expect(result.data.actor).toBe("cli")
      expect(result.data.payload).not.toHaveProperty("force")
    }
  })
})

describe("buildIngestJobData", () => {
  it("produces a valid IngestJobMessage", () => {
    const data = buildIngestJobData({ uri: "https://example.com", priority: "high" }, "mcp")
    const result = IngestJobMessageSchema.safeParse(data)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.actor).toBe("mcp")
      expect(result.data.payload.priority).toBe("high")
    }
  })
})

describe("redactRedisUrl", () => {
  it("redacts password from redis URL", async () => {
    const { redactRedisUrl } = await import("../src/queues")
    const redacted = redactRedisUrl("redis://:s3cr3t@myhost:6379/0")
    expect(redacted).not.toContain("s3cr3t")
    expect(redacted).toContain("***")
    expect(redacted).toContain("myhost")
  })

  it("leaves password-free URLs unchanged", async () => {
    const { redactRedisUrl } = await import("../src/queues")
    const redacted = redactRedisUrl("redis://myhost:6379/0")
    expect(redacted).toBe("redis://myhost:6379/0")
  })
})

describe("DEFAULT_JOB_OPTIONS", () => {
  it("has attempts=3 with exponential backoff", async () => {
    const { DEFAULT_JOB_OPTIONS } = await import("../src/queues")
    expect(DEFAULT_JOB_OPTIONS.attempts).toBe(3)
    expect(DEFAULT_JOB_OPTIONS.backoff.type).toBe("exponential")
    expect(DEFAULT_JOB_OPTIONS.backoff.delay).toBeGreaterThan(0)
  })

  it("has removeOnFail with count 100", async () => {
    const { DEFAULT_JOB_OPTIONS } = await import("../src/queues")
    expect(DEFAULT_JOB_OPTIONS.removeOnFail).toEqual({ count: 100 })
  })
})
