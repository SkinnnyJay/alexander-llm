import { describe, expect, it } from "vitest"
import { initialSelection, requestedVaultFile, vaultFileHref } from "../lib/vault-link"

describe("vault links", () => {
  it("round-trips a path through the href", () => {
    const href = vaultFileHref("wiki/a b&c.md")
    expect(requestedVaultFile(href.slice(href.indexOf("?")))).toBe("wiki/a b&c.md")
  })

  it("prefers the requested file, then the previous one, then the first", () => {
    const paths = ["raw/a.md", "wiki/b.md"]
    expect(initialSelection(paths, "wiki/b.md", "raw/a.md")).toBe("wiki/b.md")
    expect(initialSelection(paths, "missing.md", "wiki/b.md")).toBe("wiki/b.md")
    expect(initialSelection(paths, null, null)).toBe("raw/a.md")
    expect(initialSelection([], "x.md", null)).toBeNull()
  })
})
