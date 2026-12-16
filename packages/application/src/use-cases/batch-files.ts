import { readdirSync, type Stats, statSync } from "node:fs"
import { join } from "node:path"

const MAX_BATCH_DEPTH = 12

interface WalkOptions {
  extensions: string[]
  onPath: (path: string) => boolean
}

function readEntries(dir: string): string[] {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}

function statOrNull(path: string): Stats | null {
  try {
    return statSync(path)
  } catch {
    return null
  }
}

function hasExtension(name: string, extensions: string[]): boolean {
  const lower = name.toLowerCase()
  return extensions.some((extension) => lower.endsWith(extension))
}

export function collectBatchFiles(dir: string, options: WalkOptions, depth = 0): string[] {
  if (depth > MAX_BATCH_DEPTH) return []
  const out: string[] = []
  for (const name of readEntries(dir)) {
    if (name === "." || name === "..") continue
    const full = join(dir, name)
    const stats = statOrNull(full)
    if (stats?.isDirectory()) {
      if (options.onPath(full)) out.push(...collectBatchFiles(full, options, depth + 1))
      continue
    }
    if (!(stats?.isFile() && hasExtension(name, options.extensions))) continue
    if (options.onPath(full)) out.push(full)
  }
  return out
}
