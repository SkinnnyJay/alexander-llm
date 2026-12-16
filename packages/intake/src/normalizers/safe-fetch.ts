import { type FetchHop, pinnedFetch } from "./pinned-fetch"
import { blockedError } from "./ssrf-guard"

const MOVED_PERMANENTLY = 301
const FOUND = 302
const SEE_OTHER = 303
const TEMPORARY_REDIRECT = 307
const PERMANENT_REDIRECT = 308
const REDIRECT_STATUSES = new Set([
  MOVED_PERMANENTLY,
  FOUND,
  SEE_OTHER,
  TEMPORARY_REDIRECT,
  PERMANENT_REDIRECT,
])
const MAX_REDIRECTS = 10

/**
 * GET for untrusted URLs. Every hop, including each redirect, is checked and then connected
 * to the very address that was checked (see `pinned-fetch`), so a DNS answer that changes
 * between check and connect cannot reach a private address.
 */
export async function safeFetch(
  uri: string,
  init: { signal: AbortSignal },
  fetchHop: FetchHop = pinnedFetch,
): Promise<Response> {
  let url = uri
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetchHop(url, init)
    if (!REDIRECT_STATUSES.has(res.status)) return res
    const location = res.headers.get("location")
    if (!location) return res
    await res.body?.cancel()
    url = new URL(location, url).href
  }
  throw blockedError(`Too many redirects: ${uri}`)
}
