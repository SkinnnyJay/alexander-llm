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
    throw createError("POLICY_DENIED", "domain", `Writes must be under raw/, wiki/, or system/: ${relPath}`)
  }
}
