import { randomUUID } from "node:crypto"
import {
  existsSync,
  linkSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { join } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { UTF8 } from "./constants"

const LOCK_FILE = "compendium-write.lock"
const RETRY_MS = 25
const ACQUIRE_TIMEOUT_MS = 30_000
const STALE_MS = 120_000

const UNPARSEABLE_STALE_MS = 5_000

function readOwner(lockPath: string): string | undefined {
  try {
    return readFileSync(lockPath, UTF8)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined
    throw err
  }
}

/** True only for a lock that exists and whose owner died, or that is unreadable and old. */
function isStale(lockPath: string, owner: string): boolean {
  try {
    const age = Date.now() - statSync(lockPath).mtimeMs
    const pid = Number.parseInt(owner, 10)
    if (!Number.isInteger(pid) || pid <= 0) return age > UNPARSEABLE_STALE_MS
    process.kill(pid, 0)
    return age > STALE_MS
  } catch (err) {
    // A lock that vanished was released or taken over: not ours to remove.
    return (err as NodeJS.ErrnoException).code === "ESRCH"
  }
}

function removeQuietly(path: string): void {
  try {
    unlinkSync(path)
  } catch {
    /* already removed by its owner or another waiter */
  }
}

/**
 * Removes a stale lock by renaming it away first, so a waiter cannot delete a lock that
 * another process created after the staleness check: it checks what it renamed and puts
 * a live lock back.
 */
function removeStale(lockPath: string, owner: string): void {
  const aside = `${lockPath}.${process.pid}.${randomUUID()}.stale`
  try {
    renameSync(lockPath, aside)
  } catch {
    return
  }
  if (readOwner(aside) !== owner) {
    try {
      linkSync(aside, lockPath)
    } catch {
      /* someone else already took the lock */
    }
  }
  removeQuietly(aside)
}

/**
 * Creates the lock file exclusively; returns its token, or undefined when someone else
 * holds it. The token is written to a private file first and linked into place, so the lock
 * is never visible empty.
 */
function tryCreate(lockPath: string): string | undefined {
  const token = `${process.pid}:${randomUUID()}`
  const staging = `${lockPath}.${process.pid}.${randomUUID()}.tmp`
  writeFileSync(staging, token)
  try {
    linkSync(staging, lockPath)
    return token
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return undefined
    throw err
  } finally {
    removeQuietly(staging)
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
  let token = tryCreate(lockPath)
  while (token === undefined) {
    const owner = readOwner(lockPath)
    if (owner !== undefined && isStale(lockPath, owner)) {
      removeStale(lockPath, owner)
      token = tryCreate(lockPath)
      continue
    }
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for the vault write lock at ${lockPath}`)
    }
    if (owner !== undefined) await sleep(RETRY_MS)
    token = tryCreate(lockPath)
  }
  const held = token
  return () => {
    // Only the holder's own lock: after a takeover the file belongs to someone else.
    if (readOwner(lockPath) === held) removeQuietly(lockPath)
  }
}
