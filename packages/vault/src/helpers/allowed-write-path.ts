import { realpathSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { createError } from "@alexander-llm/errors"

const PREFIXES = ["raw/", "wiki/", "system/"] as const

export function normalizeVaultRelPath(relPath: string): string {
  return relPath.replace(/\\/g, "/").replace(/^\.\/+/, "")
}

/** Throws an AppError with code POLICY_DENIED when the relative vault path is not under raw/, wiki/, or system/. */
export function assertAllowedVaultWritePath(relPath: string): void {
  const n = normalizeVaultRelPath(relPath)
  if (!n || n.includes("..") || n.startsWith("/")) {
    throw createError("POLICY_DENIED", "domain", `Invalid vault path: ${relPath}`)
  }
  const allowed = PREFIXES.some((p) => n.startsWith(p))
  if (!allowed) {
    throw createError(
      "POLICY_DENIED",
      "domain",
      `Writes must be under raw/, wiki/, or system/: ${relPath}`,
    )
  }
}

/**
 * Resolves symlinks and verifies the resulting path stays inside vaultRoot.
 * Call this with the full absolute path (join(vaultRoot, relPath)) *after*
 * the file/directory has been created so realpath can resolve.
 */
export function assertInsideVault(vaultRoot: string, fullPath: string): void {
  let realVault: string
  let realTarget: string
  try {
    realVault = realpathSync(vaultRoot)
  } catch {
    realVault = resolve(vaultRoot)
  }
  try {
    realTarget = realpathSync(fullPath)
  } catch {
    const rel = relative(resolve(vaultRoot), resolve(fullPath))
    realTarget = join(realVault, rel)
  }
  const rel = relative(realVault, realTarget)
  if (rel.startsWith("..") || rel.startsWith("/")) {
    throw createError(
      "PATH_ESCAPE",
      "domain",
      `Path escapes vault root after symlink resolution: ${fullPath}`,
    )
  }
}
