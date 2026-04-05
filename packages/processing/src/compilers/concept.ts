export async function compileConceptPage(
  rawContent: string,
  sourceId: string,
): Promise<{ title: string; content: string; claimIds: string[] }> {
  const titleMatch = rawContent.match(/^#\s+(.+)$/m)
  const title = titleMatch ? titleMatch[1]!.trim() : sourceId

  return {
    title,
    content: rawContent,
    claimIds: [],
  }
}
