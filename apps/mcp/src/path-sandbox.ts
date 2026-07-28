import { resolve, relative } from "path"
import { realpathSync } from "fs"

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
 * Assert that `targetPath` resolves to a location inside the CWD subtree
 * (or an explicitly added allowlist root). Throws on escape.
 */
export function assertPathInSandbox(targetPath: string): string {
  if (targetPath.includes("\0")) {
    throw new Error(`Path contains null byte: "${targetPath}"`)
  }
  const resolved = resolve(targetPath)
  let real: string
  try {
    real = realpathSync(resolved)
  } catch {
    real = resolved
  }
  const roots = getDefaultRoots()
  for (const root of roots) {
    const rel = relative(root, real)
    if (!rel.startsWith("..") && !rel.startsWith("/")) return real
  }
  throw new Error(
    `Path "${targetPath}" escapes the allowed sandbox. Allowed roots: ${roots.join(", ")}`,
  )
}
