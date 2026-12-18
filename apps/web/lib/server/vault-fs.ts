import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { join, normalize, relative } from "node:path"

import { VAULT_ROOTS, type VaultRoot } from "../vault-roots"
import { UTF8 } from "./encoding"

export const FILE_NOT_FOUND = "File not found"

/** Normalized vault-relative path like `wiki/concepts/foo.md`, or throws. */
export function assertSafeVaultMarkdownRel(input: string): string {
  const n = normalize(input.trim()).replace(/\\/g, "/")
  if (!n || n.includes("..") || n.startsWith("/")) {
    throw new Error("Invalid path")
  }
  const top = n.split("/")[0]
  if (!VAULT_ROOTS.includes(top as VaultRoot)) {
    throw new Error("Path must be under raw/, wiki/, or system/")
  }
  if (!n.toLowerCase().endsWith(".md")) {
    throw new Error("Only .md files can be opened")
  }
  return n
}

function walkMarkdown(absDir: string, relPrefix: string, out: string[]): void {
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
      walkMarkdown(abs, rel, out)
    } else if (name.toLowerCase().endsWith(".md")) {
      out.push(rel.replace(/\\/g, "/"))
    }
  }
}

export function listVaultMarkdownRelPaths(vaultRoot: string): string[] {
  const out: string[] = []

  for (const root of VAULT_ROOTS) {
    walkMarkdown(join(vaultRoot, root), root, out)
  }

  return [...new Set(out)].sort((a, b) => a.localeCompare(b))
}

export function readVaultMarkdownFile(vaultRoot: string, rel: string): string {
  const safe = assertSafeVaultMarkdownRel(rel)
  const full = join(vaultRoot, safe)
  if (!existsSync(full)) {
    throw new Error(FILE_NOT_FOUND)
  }
  const realVault = realpathSync(vaultRoot)
  const realFull = realpathSync(full)
  const resolved = relative(realVault, realFull)
  if (resolved.startsWith("..") || resolved.startsWith("/")) {
    throw new Error("Path escapes vault root")
  }
  return readFileSync(realFull, UTF8)
}
