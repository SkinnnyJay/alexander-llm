import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { join, normalize, relative } from "node:path"

const TOP = ["raw", "wiki", "system"] as const

/** Normalized vault-relative path like `wiki/concepts/foo.md`, or throws. */
export function assertSafeVaultMarkdownRel(input: string): string {
  const n = normalize(input.trim()).replace(/\\/g, "/")
  if (!n || n.includes("..") || n.startsWith("/")) {
    throw new Error("Invalid path")
  }
  const top = n.split("/")[0]
  if (!TOP.includes(top as (typeof TOP)[number])) {
    throw new Error("Path must be under raw/, wiki/, or system/")
  }
  if (!n.toLowerCase().endsWith(".md")) {
    throw new Error("Only .md files can be opened")
  }
  return n
}

export function listVaultMarkdownRelPaths(vaultRoot: string): string[] {
  const out: string[] = []

  function walk(absDir: string, relPrefix: string): void {
    if (!existsSync(absDir)) return
    for (const name of readdirSync(absDir)) {
      if (name.startsWith(".")) continue
      const abs = join(absDir, name)
      const rel = relPrefix ? `${relPrefix}/${name}` : name
      let st: ReturnType<typeof statSync>
      try {
        st = statSync(abs)
      } catch {
        continue
      }
      if (st.isDirectory()) {
        walk(abs, rel)
      } else if (name.toLowerCase().endsWith(".md")) {
        out.push(rel.replace(/\\/g, "/"))
      }
    }
  }

  for (const root of TOP) {
    walk(join(vaultRoot, root), root)
  }

  return [...new Set(out)].sort((a, b) => a.localeCompare(b))
}

export function readVaultMarkdownFile(vaultRoot: string, rel: string): string {
  const safe = assertSafeVaultMarkdownRel(rel)
  const full = join(vaultRoot, safe)
  if (!existsSync(full)) {
    throw new Error("File not found")
  }
  const realVault = realpathSync(vaultRoot)
  const realFull = realpathSync(full)
  const resolved = relative(realVault, realFull)
  if (resolved.startsWith("..") || resolved.startsWith("/")) {
    throw new Error("Path escapes vault root")
  }
  return readFileSync(realFull, "utf-8")
}
