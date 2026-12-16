import { randomUUID } from "node:crypto"
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { readPage, readRaw } from "../src/operations/read"

describe("readPage path validation", () => {
  const base = join(tmpdir(), `vault-read-test-${randomUUID().slice(0, 8)}`)
  const vaultRoot = join(base, "vault")

  beforeAll(() => {
    mkdirSync(join(vaultRoot, "wiki", "concepts"), { recursive: true })
    mkdirSync(join(vaultRoot, "system"), { recursive: true })
    writeFileSync(join(vaultRoot, "wiki", "concepts", "test.md"), "# Test")
    writeFileSync(join(vaultRoot, "system", "index.md"), "# Index")
  })

  afterAll(() => {
    rmSync(base, { recursive: true, force: true })
  })

  it("reads a valid wiki page", () => {
    const result = readPage(vaultRoot, {
      requestId: "r1",
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { pageId: "test", vaultPath: "wiki/concepts/test.md" },
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.content).toBe("# Test")
  })

  it("rejects path traversal with ..", () => {
    const result = readPage(vaultRoot, {
      requestId: "r2",
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { pageId: "evil", vaultPath: "../../../etc/passwd" },
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe("PATH_ESCAPE")
  })

  it("rejects absolute paths", () => {
    const result = readPage(vaultRoot, {
      requestId: "r3",
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { pageId: "evil", vaultPath: "/etc/passwd" },
    })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe("PATH_ESCAPE")
  })
})

describe("readRaw path validation", () => {
  const base = join(tmpdir(), `vault-readraw-test-${randomUUID().slice(0, 8)}`)
  const vaultRoot = join(base, "vault")

  beforeAll(() => {
    mkdirSync(join(vaultRoot, "raw"), { recursive: true })
    writeFileSync(join(vaultRoot, "raw", "src_abc.md"), "raw content")
  })

  afterAll(() => {
    rmSync(base, { recursive: true, force: true })
  })

  it("reads a valid raw file", () => {
    const result = readRaw(vaultRoot, {
      requestId: "r1",
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { sourceId: "src_abc" },
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.data.content).toBe("raw content")
  })

  it("returns error for missing raw file", () => {
    const result = readRaw(vaultRoot, {
      requestId: "r2",
      requestedAt: new Date().toISOString(),
      actor: "cli",
      payload: { sourceId: "src_nonexistent" },
    })
    expect(result.ok).toBe(false)
  })
})
