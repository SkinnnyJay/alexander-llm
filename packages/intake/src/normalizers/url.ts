import TurndownService from "turndown"

const turndown = new TurndownService({ headingStyle: "atx" })

export async function normalizeUrl(uri: string): Promise<string> {
  const res = await fetch(uri)
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${uri}`)
  const html = await res.text()
  const markdown = turndown.turndown(html)
  return markdown.trim()
}
