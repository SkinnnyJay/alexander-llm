import { existsSync, readFileSync, realpathSync } from "node:fs"
import { join, sep } from "node:path"
import { DEFAULT_SEARCH_LIMIT, UTF8 } from "./constants"
import { titleFromContent, walkMarkdown } from "./vault-markdown"

export { readSnippetsForHits } from "./vault-markdown"

export interface SearchHit {
  vaultPath: string
  title: string
  snippet: string
  score: number
}

const Scores = { index: 100, frontmatter: 50, body: 25, raw: 10 } as const

const FRONTMATTER_FENCE = "---"
const CLOSING_FENCE = `\n${FRONTMATTER_FENCE}`
const FALLBACK_SNIPPET_CHARS = 200
const SNIPPET_LEAD_CHARS = 80
const SNIPPET_CHARS = 240

/** True when `rel` exists and, with symlinks resolved, is still inside the vault. */
function isInsideVault(vaultPath: string, rel: string): boolean {
  const full = join(vaultPath, rel)
  if (!existsSync(full)) return false
  return realpathSync(full).startsWith(realpathSync(vaultPath) + sep)
}

function extractBacktickPaths(line: string): string[] {
  return [...line.matchAll(/`([^`]+\.md)`/g)].map((m) => (m[1] ?? "").replace(/\\/g, "/"))
}

function parseFrontmatter(content: string): { fm: string; body: string } | null {
  if (!content.startsWith(FRONTMATTER_FENCE)) return null
  const end = content.indexOf(CLOSING_FENCE, FRONTMATTER_FENCE.length)
  if (end === -1) return null
  return {
    fm: content.slice(FRONTMATTER_FENCE.length, end).toLowerCase(),
    body: content.slice(end + CLOSING_FENCE.length),
  }
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim()
}

function snippetAround(content: string, q: string): string {
  const idx = content.toLowerCase().indexOf(q)
  if (idx === -1) return collapse(content.slice(0, FALLBACK_SNIPPET_CHARS))
  const start = Math.max(0, idx - SNIPPET_LEAD_CHARS)
  return collapse(content.slice(start, start + SNIPPET_CHARS))
}

interface Search {
  vaultPath: string
  q: string
  byPath: Map<string, SearchHit>
}

/** Pages listed on a `system/index.md` row that matches the query. */
function matchIndexRows({ vaultPath, q, byPath }: Search): void {
  const indexPath = join(vaultPath, "system/index.md")
  if (!existsSync(indexPath)) return
  const rows = readFileSync(indexPath, UTF8)
    .split("\n")
    .filter((line) => line.toLowerCase().includes(q))
  for (const line of rows) {
    for (const rel of extractBacktickPaths(line)) {
      if (byPath.has(rel) || !isInsideVault(vaultPath, rel)) continue
      const body = readFileSync(join(vaultPath, rel), UTF8)
      const title = titleFromContent(body, rel)
      byPath.set(rel, { vaultPath: rel, title, snippet: line.trim(), score: Scores.index })
    }
  }
}

/** Adds each not-yet-matched file for which `match` yields a snippet. */
function matchFiles(
  { vaultPath, byPath }: Search,
  files: string[],
  score: number,
  match: (content: string) => string | null,
): void {
  for (const rel of files) {
    if (byPath.has(rel) || !isInsideVault(vaultPath, rel)) continue
    const content = readFileSync(join(vaultPath, rel), UTF8)
    const snippet = match(content)
    if (snippet === null) continue
    const title = titleFromContent(content, rel)
    byPath.set(rel, { vaultPath: rel, title, snippet, score })
  }
}

function markdownUnder(vaultPath: string, folder: string): string[] {
  const files: string[] = []
  walkMarkdown(join(vaultPath, folder), vaultPath, files)
  return files
}

/**
 * Search ladder: **system/index.md** row match → **YAML frontmatter** match → **body** substring (wiki, then raw).
 */
export async function searchVault(
  vaultPath: string,
  query: string,
  limit = DEFAULT_SEARCH_LIMIT,
): Promise<SearchHit[]> {
  const q = query.trim().toLowerCase()
  if (!q) return []

  const search: Search = { vaultPath, q, byPath: new Map() }
  matchIndexRows(search)

  const wikiFiles = markdownUnder(vaultPath, "wiki")
  matchFiles(search, wikiFiles, Scores.frontmatter, (content) =>
    parseFrontmatter(content)?.fm.includes(q) ? snippetAround(content, q) : null,
  )
  matchFiles(search, wikiFiles, Scores.body, (content) => {
    const body = parseFrontmatter(content)?.body ?? content
    return body.toLowerCase().includes(q) ? snippetAround(body, q) : null
  })
  matchFiles(search, markdownUnder(vaultPath, "raw"), Scores.raw, (content) =>
    content.toLowerCase().includes(q) ? snippetAround(content, q) : null,
  )

  const hits = [...search.byPath.values()].sort(
    (a, b) => b.score - a.score || a.vaultPath.localeCompare(b.vaultPath),
  )
  return hits.slice(0, limit)
}
