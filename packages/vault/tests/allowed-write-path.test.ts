import { randomUUID } from "node:crypto"
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { assertAllowedVaultWritePath, assertInsideVault } from "../src/helpers/allowed-write-path"

describe("assertAllowedVaultWritePath", () => {
  it("allows raw/, wiki/, system/ prefixes", () => {
    expect(() => assertAllowedVaultWritePath("raw/src_abc.md")).not.toThrow()
    expect(() => assertAllowedVaultWritePath("wiki/concepts/foo.md")).not.toThrow()
    expect(() => assertAllowedVaultWritePath("system/index.md")).not.toThrow()
  })

  it("rejects paths with ..", () => {
    expect(() => assertAllowedVaultWritePath("raw/../../../etc/passwd")).toThrow()
  })

  it("rejects absolute paths", () => {
    expect(() => assertAllowedVaultWritePath("/etc/passwd")).toThrow()
  })

  it("rejects paths outside allowed prefixes", () => {
    expect(() => assertAllowedVaultWritePath("data/secrets.md")).toThrow()
  })
})

describe("assertInsideVault", () => {
  const base = join(tmpdir(), `vault-symlink-test-${randomUUID().slice(0, 8)}`)
  const vaultRoot = join(base, "vault")
  const outside = join(base, "outside")

  it("passes for a real path inside vault", () => {
    mkdirSync(join(vaultRoot, "raw"), { recursive: true })
    writeFileSync(join(vaultRoot, "raw", "test.md"), "hi")
    expect(() => assertInsideVault(vaultRoot, join(vaultRoot, "raw", "test.md"))).not.toThrow()
  })

  it("rejects a symlink that escapes the vault", () => {
    mkdirSync(outside, { recursive: true })
    writeFileSync(join(outside, "secret.md"), "secret")
    mkdirSync(join(vaultRoot, "wiki"), { recursive: true })
    const link = join(vaultRoot, "wiki", "escape-link.md")
    try {
      symlinkSync(join(outside, "secret.md"), link)
    } catch {
      return
    }
    expect(() => assertInsideVault(vaultRoot, link)).toThrow("escapes vault root")
    rmSync(base, { recursive: true, force: true })
  })
})
