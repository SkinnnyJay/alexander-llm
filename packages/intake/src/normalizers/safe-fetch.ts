import { assertSafeRemoteUrlAsync, blockedError } from "./ssrf-guard"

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

/** `fetch` for untrusted URLs: the SSRF check runs on the URL and again on every redirect hop. */
export async function safeFetch(uri: string, init: { signal: AbortSignal }): Promise<Response> {
  let url = uri
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertSafeRemoteUrlAsync(url)
    const res = await fetch(url, { ...init, redirect: "manual" })
    if (!REDIRECT_STATUSES.has(res.status)) return res
    const location = res.headers.get("location")
    if (!location) return res
    await res.body?.cancel()
    url = new URL(location, url).href
  }
  throw blockedError(`Too many redirects: ${uri}`)
}
