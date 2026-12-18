import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs"
import { join } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { UTF8 } from "./constants"

const LOCK_FILE = "compendium-write.lock"
const RETRY_MS = 25
const ACQUIRE_TIMEOUT_MS = 30_000
const STALE_MS = 120_000

function ownerIsGone(lockPath: string): boolean {
  try {
    const pid = Number.parseInt(readFileSync(lockPath, UTF8), 10)
    if (Number.isInteger(pid) && pid > 0) {
      process.kill(pid, 0)
      return Date.now() - statSync(lockPath).mtimeMs > STALE_MS
    }
    return true
  } catch (err) {
    return (
      (err as NodeJS.ErrnoException).code === "ESRCH" ||
      (err as NodeJS.ErrnoException).code === "ENOENT"
    )
  }
}

function removeQuietly(path: string): void {
  try {
    unlinkSync(path)
  } catch {
    /* already removed by its owner or another waiter */
  }
}

/** Creates the lock file exclusively; returns false when someone else holds it. */
function tryCreate(lockPath: string): boolean {
  try {
    const fd = openSync(lockPath, "wx")
    writeSync(fd, String(process.pid))
    closeSync(fd)
    return true
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false
    throw err
  }
}

/**
 * Cross-process write lock kept inside the vault's `.git` directory, so the CLI, MCP
 * server, web app and worker never run `git add`/`commit` at the same time.
 * Returns a release function; a no-op when the vault has no `.git` directory.
 */
export async function acquireVaultFileLock(vaultPath: string): Promise<() => void> {
  const gitDir = join(vaultPath, ".git")
  if (!existsSync(gitDir) || !statSync(gitDir).isDirectory()) return () => {}
  const lockPath = join(gitDir, LOCK_FILE)
  const deadline = Date.now() + ACQUIRE_TIMEOUT_MS
  while (!tryCreate(lockPath)) {
    if (ownerIsGone(lockPath)) {
      removeQuietly(lockPath)
      continue
    }
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for the vault write lock at ${lockPath}`)
    }
    await sleep(RETRY_MS)
  }
  return () => removeQuietly(lockPath)
}
