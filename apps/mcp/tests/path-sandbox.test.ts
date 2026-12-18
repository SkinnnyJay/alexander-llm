import { mkdtempSync, realpathSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { assertLocalInputInSandbox } from "../src/path-sandbox"

describe("assertLocalInputInSandbox", () => {
  let dir: string

  beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "mcp-sandbox-")))
    vi.spyOn(process, "cwd").mockReturnValue(dir)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("allows an ordinary file inside the working directory", () => {
    writeFileSync(join(dir, "notes.md"), "x")
    expect(() => assertLocalInputInSandbox(join(dir, "notes.md"))).not.toThrow()
  })

  it.each([".env", ".env.local", ".env.production"])("refuses %s", (name) => {
    writeFileSync(join(dir, name), "KEY=secret")
    expect(() => assertLocalInputInSandbox(join(dir, name))).toThrow("environment file")
    expect(() => assertLocalInputInSandbox(`file://${join(dir, name)}`)).toThrow("environment file")
  })
})
