import { describe, it, expect } from "vitest"
import { buildTsQuery, buildSearchSql, buildUpsertSql, normaliseScores, type FtsHit } from "../src/fts-helpers"

describe("buildTsQuery", () => {
  it("joins words with &", () => {
    expect(buildTsQuery("hello world")).toBe("hello & world")
  })

  it("strips tsquery operators", () => {
    expect(buildTsQuery("foo | bar & !baz")).toBe("foo & bar & baz")
  })

  it("strips parentheses and quotes", () => {
    expect(buildTsQuery("(hello) 'world'")).toBe("hello & world")
  })

  it("returns null for empty input", () => {
    expect(buildTsQuery("")).toBeNull()
    expect(buildTsQuery("   ")).toBeNull()
  })

  it("handles single word", () => {
    expect(buildTsQuery("knowledge")).toBe("knowledge")
  })

  it("collapses multiple spaces", () => {
    expect(buildTsQuery("  foo   bar  ")).toBe("foo & bar")
  })
})

describe("buildSearchSql", () => {
  it("returns valid SQL with two parameters", () => {
    const { text, paramIndex } = buildSearchSql(10)
    expect(text).toContain("$1")
    expect(text).toContain("$2")
    expect(text).toContain("plainto_tsquery")
    expect(text).toContain("ts_rank_cd")
    expect(text).toContain("body_tsv")
    expect(paramIndex.query).toBe(1)
    expect(paramIndex.limit).toBe(2)
  })

  it("uses ts_headline for snippets", () => {
    const { text } = buildSearchSql(5)
    expect(text).toContain("ts_headline")
  })
})

describe("buildUpsertSql", () => {
  it("returns upsert SQL targeting pages table", () => {
    const sql = buildUpsertSql()
    expect(sql).toContain("INSERT INTO pages")
    expect(sql).toContain("ON CONFLICT (vault_path)")
    expect(sql).toContain("to_tsvector")
  })
})

describe("normaliseScores", () => {
  it("returns empty array for empty input", () => {
    expect(normaliseScores([])).toEqual([])
  })

  it("scales highest score to 100", () => {
    const hits: FtsHit[] = [
      { vaultPath: "a.md", title: "A", snippet: "", score: 0.5 },
      { vaultPath: "b.md", title: "B", snippet: "", score: 1.0 },
      { vaultPath: "c.md", title: "C", snippet: "", score: 0.25 },
    ]
    const result = normaliseScores(hits)
    expect(result[1]!.score).toBe(100)
    expect(result[0]!.score).toBe(50)
    expect(result[2]!.score).toBe(25)
  })

  it("handles all-zero scores", () => {
    const hits: FtsHit[] = [
      { vaultPath: "a.md", title: "A", snippet: "", score: 0 },
    ]
    const result = normaliseScores(hits)
    expect(result[0]!.score).toBe(0)
  })

  it("preserves vaultPath and title", () => {
    const hits: FtsHit[] = [
      { vaultPath: "wiki/concepts/pg_1.md", title: "Hello", snippet: "snip", score: 0.8 },
    ]
    const result = normaliseScores(hits)
    expect(result[0]!.vaultPath).toBe("wiki/concepts/pg_1.md")
    expect(result[0]!.title).toBe("Hello")
    expect(result[0]!.snippet).toBe("snip")
    expect(result[0]!.score).toBe(100)
  })
})
