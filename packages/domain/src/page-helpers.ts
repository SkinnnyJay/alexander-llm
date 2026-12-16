import { createHash } from "node:crypto"

const PAGE_ID_CHARS = 12

const KIND_TO_FOLDER: Record<string, string> = {
  entity: "entities",
  concept: "concepts",
  synthesis: "syntheses",
  notebook: "notebooks",
  run: "runs",
}

export function generatePageId(pageKind: string, title: string, sourceIds: string[]): string {
  const input = pageKind + title + sourceIds.join(",")
  return `pg_${createHash("sha256").update(input).digest("hex").slice(0, PAGE_ID_CHARS)}`
}

export function buildPageVaultPath(pageKind: string, pageId: string): string {
  const folder = KIND_TO_FOLDER[pageKind] ?? "pages"
  return `wiki/${folder}/${pageId}.md`
}

export function buildFrontmatter(fields: Record<string, unknown>): string {
  const lines = ["---"]
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue
    if (Array.isArray(value)) {
      lines.push(`${key}:`)
      for (const item of value) lines.push(`  - ${item}`)
    } else {
      lines.push(`${key}: ${JSON.stringify(value)}`)
    }
  }
  lines.push("---")
  return lines.join("\n")
}
