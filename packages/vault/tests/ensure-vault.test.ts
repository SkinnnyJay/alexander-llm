import { describe, it, expect, afterEach } from "vitest"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { ensureVaultReady } from "../src/ensure-vault"
import { makeTempGitRepo, type TempGitRepo } from "../src/test-utils/make-temp-git-repo"
import { simpleGit } from "simple-git"

let repo: TempGitRepo | undefined

afterEach(() => {
  repo?.cleanup()
})

describe("ensureVaultReady", () => {
  it("creates directory, inits git, and returns resolved path", async () => {
    repo = await makeTempGitRepo("ensure-vault-")
    const nested = join(repo.dir, "labwiki", "vault")

    const resolved = await ensureVaultReady(nested)

    expect(existsSync(nested)).toBe(true)
    expect(resolved).toBe(nested)
    const git = simpleGit(resolved)
    expect(await git.checkIsRepo()).toBe(true)
  })
})
