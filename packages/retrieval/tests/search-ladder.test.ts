import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { searchVault } from "../src/search"

describe("searchVault ladder", () => {
  let dir: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ret-search-"))
    mkdirSync(join(dir, "system"), { recursive: true })
    mkdirSync(join(dir, "wiki/concepts"), { recursive: true })
    mkdirSync(join(dir, "raw"), { recursive: true })
    writeFileSync(
      join(dir, "system/index.md"),
      [
        "# Index",
        "",
        "| Page | Path |",
        "|------|------|",
        "| [[pg_x]] Alpha | `wiki/concepts/pg_x.md` |",
        "",
      ].join("\n"),
      "utf-8",
    )
    writeFileSync(
      join(dir, "wiki/concepts/pg_x.md"),
      [
        "---",
        "title: Alpha",
        "tags: [unique-ladder-tag]",
        "---",
        "",
        "# Alpha",
        "",
        "body has zzz-body-term.",
        "",
      ].join("\n"),
      "utf-8",
    )
    writeFileSync(
      join(dir, "wiki/concepts/pg_y.md"),
      "# Beta\n\nonly zzz-body-term here.\n",
      "utf-8",
    )
    writeFileSync(
      join(dir, "raw/src_z.md"),
      "# Raw\n\nzzz-body-term in raw layer\nzzz-raw-only-token\n",
      "utf-8",
    )
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it("ranks index-linked hit above body-only wiki hit for index keyword", async () => {
    const hits = await searchVault(dir, "alpha", 10)
    expect(hits[0]?.vaultPath).toBe("wiki/concepts/pg_x.md")
    expect(hits[0]?.score).toBeGreaterThanOrEqual(100)
  })

  it("finds frontmatter tag before body-only match", async () => {
    const hits = await searchVault(dir, "unique-ladder-tag", 10)
    const first = hits[0]
    expect(first?.vaultPath).toBe("wiki/concepts/pg_x.md")
    expect(first?.score).toBeGreaterThanOrEqual(50)
  })

  it("ranks wiki body match above raw body match for the same term", async () => {
    const hits = await searchVault(dir, "zzz-body-term", 10)
    const wikiHit = hits.find((h) => h.vaultPath.includes("pg_y"))
    const rawHit = hits.find((h) => h.vaultPath.startsWith("raw/"))
    expect(wikiHit).toBeDefined()
    expect(rawHit).toBeDefined()
    expect(wikiHit!.score).toBeGreaterThan(rawHit!.score)
  })

  it("finds raw-only content", async () => {
    const hits = await searchVault(dir, "zzz-raw-only-token", 5)
    expect(hits.some((h) => h.vaultPath.startsWith("raw/"))).toBe(true)
  })
})
