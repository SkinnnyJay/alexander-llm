import { describe, it, expect } from "vitest"
import { SourceSchema, PageSchema, ClaimSchema } from "../src/index"

describe("SourceSchema", () => {
  it("parses a valid source", () => {
    const result = SourceSchema.safeParse({
      id: "src_a1b2c3d4e5f6",
      kind: "source",
      version: 1,
      createdAt: "2026-04-05T00:00:00Z",
      updatedAt: "2026-04-05T00:00:00Z",
      sourceIds: [],
      uri: "https://example.com",
      contentHash: "abc123",
      rawPath: "raw/src_a1b2c3d4e5f6.md",
      status: "raw",
      tags: [],
    })
    expect(result.success).toBe(true)
  })

  it("rejects invalid status", () => {
    const result = SourceSchema.safeParse({
      id: "src_x",
      kind: "source",
      version: 1,
      createdAt: "2026-04-05T00:00:00Z",
      updatedAt: "2026-04-05T00:00:00Z",
      sourceIds: [],
      uri: "https://x.com",
      contentHash: "x",
      rawPath: "raw/src_x.md",
      status: "unknown",
      tags: [],
    })
    expect(result.success).toBe(false)
  })
})

describe("PageSchema", () => {
  it("parses a valid concept page", () => {
    const result = PageSchema.safeParse({
      id: "pg_abc123",
      kind: "concept",
      version: 1,
      createdAt: "2026-04-05T00:00:00Z",
      updatedAt: "2026-04-05T00:00:00Z",
      sourceIds: ["src_a1b2c3"],
      title: "LLM Wiki",
      vaultPath: "wiki/concepts/pg_abc123.md",
      status: "compiled",
      claimIds: [],
      backlinks: [],
    })
    expect(result.success).toBe(true)
  })

  it("accepts optional compileMode", () => {
    const result = PageSchema.safeParse({
      id: "pg_abc123",
      kind: "concept",
      version: 1,
      createdAt: "2026-04-05T00:00:00Z",
      updatedAt: "2026-04-05T00:00:00Z",
      sourceIds: ["src_a1b2c3"],
      title: "LLM Wiki",
      vaultPath: "wiki/concepts/pg_abc123.md",
      status: "compiled",
      claimIds: [],
      backlinks: [],
      compileMode: "passthrough",
    })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.compileMode).toBe("passthrough")
  })

  it("rejects kind: source on Page", () => {
    const result = PageSchema.safeParse({
      id: "pg_x",
      kind: "source",
      version: 1,
      createdAt: "2026-04-05T00:00:00Z",
      updatedAt: "2026-04-05T00:00:00Z",
      sourceIds: [],
      title: "x",
      vaultPath: "wiki/x.md",
      status: "draft",
      claimIds: [],
      backlinks: [],
    })
    expect(result.success).toBe(false)
  })
})

describe("ClaimSchema", () => {
  it("parses a valid claim", () => {
    const result = ClaimSchema.safeParse({
      id: "clm_abc",
      kind: "claim",
      version: 1,
      createdAt: "2026-04-05T00:00:00Z",
      updatedAt: "2026-04-05T00:00:00Z",
      sourceIds: ["src_a1b2c3"],
      pageId: "pg_abc123",
      statement: "LLMs can maintain wikis.",
      confidence: "medium",
      evidence: ["src_a1b2c3"],
    })
    expect(result.success).toBe(true)
  })
})
