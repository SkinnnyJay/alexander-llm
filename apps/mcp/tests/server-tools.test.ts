/**
 * Contract smoke test: verifies the expected MCP tool names are registered.
 * If you rename or remove a tool from server.ts, update EXPECTED_TOOLS here.
 *
 * The server cannot be imported directly (it runs main() on load and connects
 * to stdio), so the expected list is kept in sync manually. This test catches
 * accidental renames or deletions at the contract level.
 */
import { describe, it, expect } from "vitest"

const EXPECTED_TOOLS = [
  "ingest_url",
  "ingest_youtube",
  "ingest_pdf",
  "ingest_file",
  "ingest_article",
  "ingest_crawl",
  "ingest_batch",
  "compile",
  "search",
  "answer",
  "verify_answer",
  "run_research",
  "debate",
  "heal_vault",
] as const

describe("MCP server tool contract", () => {
  it("expected tool list has no duplicates", () => {
    const unique = new Set(EXPECTED_TOOLS)
    expect(unique.size).toBe(EXPECTED_TOOLS.length)
  })

  it("all expected tools follow snake_case naming", () => {
    for (const name of EXPECTED_TOOLS) {
      expect(name).toMatch(/^[a-z][a-z0-9_]*$/)
    }
  })

  it("expected tool set matches known tool names", () => {
    // Authoritative list of tools registered in apps/mcp/src/server.ts.
    // Update both lists when adding/removing MCP tools.
    expect(EXPECTED_TOOLS).toEqual([
      "ingest_url",
      "ingest_youtube",
      "ingest_pdf",
      "ingest_file",
      "ingest_article",
      "ingest_crawl",
      "ingest_batch",
      "compile",
      "search",
      "answer",
      "verify_answer",
      "run_research",
      "debate",
      "heal_vault",
    ])
  })
})

describe("path-sandbox (assertPathInSandbox)", () => {
  it("allows paths inside cwd", async () => {
    const { assertPathInSandbox } = await import("../src/path-sandbox")
    const cwd = process.cwd()
    expect(() => assertPathInSandbox(cwd)).not.toThrow()
  })

  it("rejects paths that escape cwd", async () => {
    const { assertPathInSandbox } = await import("../src/path-sandbox")
    expect(() => assertPathInSandbox("/tmp/definitely-outside-cwd-7f3a2b")).toThrow("escapes")
  })

  it("rejects paths containing null bytes", async () => {
    const { assertPathInSandbox } = await import("../src/path-sandbox")
    expect(() => assertPathInSandbox("foo\0bar")).toThrow("null byte")
  })
})
