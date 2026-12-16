import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"

export interface SearchHit {
  vaultPath: string
  title: string
  snippet: string
  score: number
}

function walkMarkdown(dir: string, base: string, out: string[]): void {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walkMarkdown(full, base, out)
    else if (name.endsWith(".md")) out.push(relative(base, full).replace(/\\/g, "/"))
  }
}

/** True when `rel` exists and, with symlinks resolved, is still inside the vault. */
function isInsideVault(vaultPath: string, rel: string): boolean {
  const full = join(vaultPath, rel)
  if (!existsSync(full)) return false
  return realpathSync(full).startsWith(realpathSync(vaultPath) + sep)
}

function extractBacktickPaths(line: string): string[] {
  const out: string[] = []
  const re = /`([^`]+\.md)`/g
  let m: RegExpExecArray | null
  while ((m = re.exec(line)) !== null) {
    out.push(m[1]!.replace(/\\/g, "/"))
  }
  return out
}

function parseFrontmatter(content: string): { fm: string; body: string } | null {
  if (!content.startsWith("---")) return null
  const end = content.indexOf("\n---", 3)
  if (end === -1) return null
  return { fm: content.slice(3, end).toLowerCase(), body: content.slice(end + 4) }
}

function titleFromContent(content: string, rel: string): string {
  const titleMatch = content.match(/^#\s+(.+)$/m)
  return titleMatch ? titleMatch[1]!.trim() : rel
}

function snippetAround(content: string, q: string): string {
  const lower = content.toLowerCase()
  const idx = lower.indexOf(q)
  if (idx === -1) return content.slice(0, 200).replace(/\s+/g, " ").trim()
  const start = Math.max(0, idx - 80)
  return content
    .slice(start, start + 240)
    .replace(/\s+/g, " ")
    .trim()
}

type Agg = { vaultPath: string; title: string; snippet: string; score: number }

function upsert(map: Map<string, Agg>, hit: Agg): void {
  const prev = map.get(hit.vaultPath)
  if (!prev || hit.score > prev.score) {
    map.set(hit.vaultPath, hit)
  }
}

/**
 * Search ladder: **system/index.md** row match → **YAML frontmatter** match → **body** substring (wiki, then raw).
 */
export async function searchVault(
  vaultPath: string,
  query: string,
  limit = 12,
): Promise<SearchHit[]> {
  const q = query.trim().toLowerCase()
  if (!q) return []

  const byPath = new Map<string, Agg>()

  const indexPath = join(vaultPath, "system/index.md")
  if (existsSync(indexPath)) {
    const idxText = readFileSync(indexPath, "utf-8")
    for (const line of idxText.split("\n")) {
      const low = line.toLowerCase()
      if (!low.includes(q)) continue
      for (const vp of extractBacktickPaths(line)) {
        if (!isInsideVault(vaultPath, vp)) continue
        const abs = join(vaultPath, vp)
        const body = readFileSync(abs, "utf-8")
        upsert(byPath, {
          vaultPath: vp,
          title: titleFromContent(body, vp),
          snippet: line.trim(),
          score: 100,
        })
      }
    }
  }

  const wikiFiles: string[] = []
  walkMarkdown(join(vaultPath, "wiki"), vaultPath, wikiFiles)
  for (const rel of wikiFiles) {
    if (byPath.has(rel) || !isInsideVault(vaultPath, rel)) continue
    const full = join(vaultPath, rel)
    const content = readFileSync(full, "utf-8")
    const parsed = parseFrontmatter(content)
    const fm = parsed?.fm ?? ""
    if (fm.includes(q)) {
      upsert(byPath, {
        vaultPath: rel,
        title: titleFromContent(content, rel),
        snippet: snippetAround(content, q),
        score: 50,
      })
    }
  }

  for (const rel of wikiFiles) {
    if (byPath.has(rel) || !isInsideVault(vaultPath, rel)) continue
    const full = join(vaultPath, rel)
    const content = readFileSync(full, "utf-8")
    const body = parseFrontmatter(content)?.body ?? content
    if (!body.toLowerCase().includes(q)) continue
    upsert(byPath, {
      vaultPath: rel,
      title: titleFromContent(content, rel),
      snippet: snippetAround(body, q),
      score: 25,
    })
  }

  const rawFiles: string[] = []
  walkMarkdown(join(vaultPath, "raw"), vaultPath, rawFiles)
  for (const rel of rawFiles) {
    if (byPath.has(rel) || !isInsideVault(vaultPath, rel)) continue
    const full = join(vaultPath, rel)
    const content = readFileSync(full, "utf-8")
    if (!content.toLowerCase().includes(q)) continue
    upsert(byPath, {
      vaultPath: rel,
      title: titleFromContent(content, rel),
      snippet: snippetAround(content, q),
      score: 10,
    })
  }

  const hits = [...byPath.values()].sort(
    (a, b) => b.score - a.score || a.vaultPath.localeCompare(b.vaultPath),
  )
  return hits.slice(0, limit)
}

export async function readSnippetsForHits(
  vaultPath: string,
  hits: SearchHit[],
  maxCharsPerHit = 4000,
): Promise<string> {
  const parts: string[] = []
  for (const h of hits) {
    const full = join(vaultPath, h.vaultPath)
    if (!existsSync(full)) continue
    const body = readFileSync(full, "utf-8").slice(0, maxCharsPerHit)
    parts.push(`### ${h.title} (${h.vaultPath})\n\n${body}`)
  }
  return parts.join("\n\n---\n\n")
}
