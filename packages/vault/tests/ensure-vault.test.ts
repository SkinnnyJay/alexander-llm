import { describe, it, expect, afterEach } from "vitest"
import { mkdtempSync, rmSync, existsSync } from "fs"
import { join } from "path"
import { tmpdir } from "os"
import { ensureVaultReady } from "../src/ensure-vault"
import { simpleGit } from "simple-git"

let tmpBase: string

afterEach(() => {
  if (tmpBase) rmSync(tmpBase, { recursive: true, force: true })
})

describe("ensureVaultReady", () => {
  it("creates directory, inits git, and returns resolved path", async () => {
    tmpBase = mkdtempSync(join(tmpdir(), "ensure-vault-"))
    const nested = join(tmpBase, "labwiki", "vault")

    const resolved = await ensureVaultReady(nested)

    expect(existsSync(nested)).toBe(true)
    expect(resolved).toBe(nested)
    const git = simpleGit(resolved)
    expect(await git.checkIsRepo()).toBe(true)
  })
})
