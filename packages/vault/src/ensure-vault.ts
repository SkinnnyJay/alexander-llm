import { existsSync, mkdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { simpleGit } from "simple-git"

function hasOwnGitMetadata(dir: string): boolean {
  const gitPath = join(dir, ".git")
  if (!existsSync(gitPath)) return false
  const st = statSync(gitPath)
  return st.isDirectory() || st.isFile()
}

/**
 * Ensures the vault directory exists and is its **own** git repo (initializes if needed).
 * Directories inside another git worktree still report `checkIsRepo() === true` walking upward;
 * we require a `.git` file/dir **in** the vault path so the vault is not the monorepo root.
 */
export async function ensureVaultReady(vaultPath: string): Promise<string> {
  const resolved = resolve(vaultPath)
  mkdirSync(resolved, { recursive: true })

  if (!hasOwnGitMetadata(resolved)) {
    const git = simpleGit(resolved)
    await git.init(["--initial-branch=main"])
    const name = process.env.VAULT_AUTHOR_NAME ?? "Compendium Agent"
    const email = process.env.VAULT_AUTHOR_EMAIL ?? "agent@compendium.local"
    await git.addConfig("user.name", name)
    await git.addConfig("user.email", email)
  }

  return resolved
}
