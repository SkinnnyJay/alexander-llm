import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { DEFAULT_VAULT_DIR_NAME, resolveVaultPath } from "../src/vault-path"

describe("resolveVaultPath", () => {
  const cwd = "/project/root"

  afterEach(() => {
    delete process.env.VAULT_PATH
    delete process.env.COMPENDIUM_CONFIG_PATH
  })

  it("uses default under cwd when no compendium.config is found", () => {
    expect(resolveVaultPath(cwd)).toBe(resolve(cwd, DEFAULT_VAULT_DIR_NAME))
  })

  it("uses default when VAULT_PATH is empty or whitespace", () => {
    process.env.VAULT_PATH = "  "
    expect(resolveVaultPath(cwd)).toBe(resolve(cwd, DEFAULT_VAULT_DIR_NAME))
  })

  it("respects explicit VAULT_PATH", () => {
    process.env.VAULT_PATH = "./custom/vault"
    expect(resolveVaultPath(cwd)).toBe(resolve(cwd, "./custom/vault"))
  })

  it("defaults next to repo root when cwd is apps/web and config is at repo root", () => {
    const root = mkdtempSync(join(tmpdir(), "vault-path-repo-"))
    try {
      mkdirSync(join(root, "apps", "web"), { recursive: true })
      writeFileSync(join(root, "compendium.config.yaml"), "{}\n", "utf-8")
      const webCwd = join(root, "apps", "web")
      expect(resolveVaultPath(webCwd)).toBe(resolve(root, DEFAULT_VAULT_DIR_NAME))
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
