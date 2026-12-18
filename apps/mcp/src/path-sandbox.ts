import { lstatSync, realpathSync } from "node:fs"
import { basename, dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const allowedRoots: string[] = []

function getDefaultRoots(): string[] {
  if (allowedRoots.length > 0) return allowedRoots
  const cwd = process.cwd()
  try {
    return [realpathSync(cwd)]
  } catch {
    return [cwd]
  }
}

export function addAllowedRoot(root: string): void {
  try {
    allowedRoots.push(realpathSync(resolve(root)))
  } catch {
    allowedRoots.push(resolve(root))
  }
}

/**
 * Real path of `resolved`, which may not exist yet: symlinks in the closest
 * existing ancestor are still followed. Returns null for a link with no target.
 */
function realpathAllowingMissing(resolved: string): string | null {
  try {
    return realpathSync(resolved)
  } catch {
    if (lstatSync(resolved, { throwIfNoEntry: false })?.isSymbolicLink()) return null
    const parent = dirname(resolved)
    if (parent === resolved) return resolved
    const realParent = realpathAllowingMissing(parent)
    return realParent === null ? null : join(realParent, basename(resolved))
  }
}

/**
 * Assert that `targetPath` resolves to a location inside the CWD subtree
 * (or an explicitly added allowlist root). Throws on escape.
 */
export function assertPathInSandbox(targetPath: string): string {
  if (targetPath.includes("\0")) {
    throw new Error(`Path contains null byte: "${targetPath}"`)
  }
  const real = realpathAllowingMissing(resolve(targetPath))
  const roots = getDefaultRoots()
  for (const root of roots) {
    if (real === null) break
    const rel = relative(root, real)
    if (!rel.startsWith("..") && !rel.startsWith("/")) return real
  }
  throw new Error(
    `Path "${targetPath}" escapes the allowed sandbox. Allowed roots: ${roots.join(", ")}`,
  )
}

const SECRET_FILE = /^\.env(\..*)?$/

/**
 * Sandbox check for an input that is read as a local path: a plain path or a file:// URI.
 * Environment files are refused so an ingest cannot copy credentials into the vault.
 */
export function assertLocalInputInSandbox(input: string): void {
  const real = assertPathInSandbox(input.startsWith("file://") ? fileURLToPath(input) : input)
  if (SECRET_FILE.test(basename(real))) {
    throw new Error(`Refusing to read environment file "${basename(real)}"`)
  }
}

/** For tools that also take URLs: everything that is not http(s) is read as a local path. */
export function assertUriSandbox(uri: string): void {
  if (uri.startsWith("http://") || uri.startsWith("https://")) return
  assertLocalInputInSandbox(uri)
}
