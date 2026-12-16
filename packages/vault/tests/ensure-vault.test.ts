import { describe, it, expect, afterEach, vi } from "vitest"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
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

  it("uses main as the branch when git defaults to another name", async () => {
    repo = await makeTempGitRepo("ensure-vault-")
    writeFileSync(join(repo.dir, ".gitconfig"), "[init]\n\tdefaultBranch = master\n")
    vi.stubEnv("HOME", repo.dir)
    vi.stubEnv("XDG_CONFIG_HOME", repo.dir)

    const resolved = await ensureVaultReady(join(repo.dir, "vault"))

    expect(readFileSync(join(resolved, ".git", "HEAD"), "utf8")).toBe("ref: refs/heads/main\n")
    vi.unstubAllEnvs()
  })
})
