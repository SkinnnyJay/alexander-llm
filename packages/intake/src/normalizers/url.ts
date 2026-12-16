import TurndownService from "turndown"
import { FETCH_TIMEOUT_MS } from "../constants"
import { safeFetch } from "./safe-fetch"

const turndown = new TurndownService({ headingStyle: "atx" })

function stripNoiseHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
}

export async function normalizeUrl(uri: string): Promise<string> {
  const res = await safeFetch(uri, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${uri}`)
  const html = stripNoiseHtml(await res.text())
  const markdown = turndown.turndown(html)
  return markdown.trim()
}
