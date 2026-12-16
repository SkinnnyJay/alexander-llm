import { createError } from "@alexander-llm/errors"
import { assertSafeRemoteUrlAsync } from "./ssrf-guard"

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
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
  throw createError("SSRF_BLOCKED", "domain", `Too many redirects: ${uri}`)
}
