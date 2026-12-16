import { describe, expect, it } from "vitest"
import { assertSafeVaultMarkdownRel } from "../lib/server/vault-fs"

describe("assertSafeVaultMarkdownRel", () => {
  it("accepts valid vault-relative paths", () => {
    expect(assertSafeVaultMarkdownRel("wiki/concepts/foo.md")).toBe("wiki/concepts/foo.md")
    expect(assertSafeVaultMarkdownRel("raw/src_abc123.md")).toBe("raw/src_abc123.md")
    expect(assertSafeVaultMarkdownRel("system/index.md")).toBe("system/index.md")
  })

  it("strips leading/trailing whitespace before validating", () => {
    expect(assertSafeVaultMarkdownRel("  wiki/concepts/foo.md  ")).toBe("wiki/concepts/foo.md")
  })

  it("rejects path traversal with ..", () => {
    expect(() => assertSafeVaultMarkdownRel("../etc/passwd")).toThrow("Invalid path")
    expect(() => assertSafeVaultMarkdownRel("wiki/../../../etc/passwd.md")).toThrow("Invalid path")
  })

  it("rejects absolute paths", () => {
    expect(() => assertSafeVaultMarkdownRel("/etc/passwd.md")).toThrow("Invalid path")
  })

  it("rejects paths outside allowed top-level dirs", () => {
    expect(() => assertSafeVaultMarkdownRel("secrets/token.md")).toThrow(
      "Path must be under raw/, wiki/, or system/",
    )
    expect(() => assertSafeVaultMarkdownRel("other/thing.md")).toThrow(
      "Path must be under raw/, wiki/, or system/",
    )
  })

  it("rejects non-.md files", () => {
    expect(() => assertSafeVaultMarkdownRel("wiki/concepts/foo.txt")).toThrow(
      "Only .md files can be opened",
    )
    expect(() => assertSafeVaultMarkdownRel("wiki/concepts/foo.js")).toThrow(
      "Only .md files can be opened",
    )
  })

  it("normalizes Windows-style backslashes", () => {
    // normalize() converts backslashes; validate the result is safe
    expect(() => assertSafeVaultMarkdownRel("wiki\\concepts\\foo.md")).not.toThrow()
  })
})
