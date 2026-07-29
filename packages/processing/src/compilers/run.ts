export async function compileRunPage(
  rawContent: string,
  sourceId: string,
): Promise<{ title: string; content: string; claimIds: string[]; mode: "passthrough" }> {
  const titleMatch = rawContent.match(/^#\s+(.+)$/m)
  const title = titleMatch ? titleMatch[1]!.trim() : `Run ${sourceId}`
  return { title, content: rawContent, claimIds: [], mode: "passthrough" }
}
