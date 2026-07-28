import TurndownService from "turndown"
import { FETCH_TIMEOUT_MS } from "../constants"

const turndown = new TurndownService({ headingStyle: "atx" })

function stripNoiseHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
}

/**
 * @param aggressive — reserved for Crawl4AI/Firecrawl later; currently strips script/style harder path same as default.
 */
export async function normalizeUrl(uri: string, aggressive = false): Promise<string> {
  const res = await fetch(uri, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${uri}`)
  let html = await res.text()
  if (aggressive) html = stripNoiseHtml(html)
  else html = stripNoiseHtml(html)
  const markdown = turndown.turndown(html)
  return markdown.trim()
}
