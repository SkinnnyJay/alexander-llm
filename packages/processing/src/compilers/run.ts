export async function compileRunPage(
  rawContent: string,
  sourceId: string,
): Promise<{ title: string; content: string; claimIds: string[] }> {
  const titleMatch = rawContent.match(/^#\s+(.+)$/m)
  const title = titleMatch ? titleMatch[1]!.trim() : `Run ${sourceId}`
  return { title, content: rawContent, claimIds: [] }
}
