import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { simpleGit } from "simple-git"

export interface TempGitRepo {
  dir: string
  cleanup: () => void
}

/**
 * Creates a temporary git repo initialised with a test user identity.
 * Call cleanup() in afterEach to remove the directory.
 */
export async function makeTempGitRepo(prefix = "vault-test-"): Promise<TempGitRepo> {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  const git = simpleGit(dir)
  await git.init(["--initial-branch=main"])
  await git.addConfig("user.name", "Test")
  await git.addConfig("user.email", "test@test.com")
  return {
    dir,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  }
}
