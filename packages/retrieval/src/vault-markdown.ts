import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { UTF8 } from "./constants"

const DEFAULT_SNIPPET_FILE_CHARS = 4000

export function walkMarkdown(dir: string, base: string, out: string[]): void {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walkMarkdown(full, base, out)
    else if (name.endsWith(".md")) out.push(relative(base, full).replace(/\\/g, "/"))
  }
}

export function titleFromContent(content: string, rel: string): string {
  return content.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? rel
}

export async function readSnippetsForHits(
  vaultPath: string,
  hits: { vaultPath: string; title: string }[],
  maxCharsPerHit = DEFAULT_SNIPPET_FILE_CHARS,
): Promise<string> {
  const parts: string[] = []
  for (const h of hits) {
    const full = join(vaultPath, h.vaultPath)
    if (!existsSync(full)) continue
    const body = readFileSync(full, UTF8).slice(0, maxCharsPerHit)
    parts.push(`### ${h.title} (${h.vaultPath})\n\n${body}`)
  }
  return parts.join("\n\n---\n\n")
}
