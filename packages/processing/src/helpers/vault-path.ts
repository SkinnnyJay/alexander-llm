const KIND_TO_FOLDER: Record<string, string> = {
  entity: "entities",
  concept: "concepts",
  synthesis: "syntheses",
  notebook: "notebooks",
  run: "runs",
}

export function buildPageVaultPath(pageKind: string, pageId: string): string {
  const folder = KIND_TO_FOLDER[pageKind] ?? "pages"
  return `wiki/${folder}/${pageId}.md`
}
