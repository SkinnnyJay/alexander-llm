import { join } from "node:path"

export function sourceIdToRawPath(sourceId: string): string {
  return join("raw", `${sourceId}.md`)
}

export function pageKindToFolder(pageKind: string): string {
  const map: Record<string, string> = {
    entity: "entities",
    concept: "concepts",
    synthesis: "syntheses",
    notebook: "notebooks",
    run: "runs",
  }
  return map[pageKind] ?? "pages"
}

export function buildVaultPath(pageKind: string, pageId: string): string {
  return join("wiki", pageKindToFolder(pageKind), `${pageId}.md`)
}
