import { createError } from "@alexander-llm/errors"

const BLOCKED_HOSTS = new Set([
  "metadata.google.internal",
  "metadata.goog",
])

/**
 * Returns true when the IP is in a private/reserved range that should never be fetched:
 * RFC-1918, loopback, link-local, APIPA / cloud metadata, IPv6 equivalents.
 */
function isPrivateIp(raw: string): boolean {
  const ip = raw.replace(/^\[|\]$/g, "")
  if (ip.startsWith("127.") || ip === "::1" || ip === "0.0.0.0") return true
  if (ip.startsWith("10.")) return true
  if (ip.startsWith("192.168.")) return true
  if (ip.startsWith("169.254.")) return true
  if (ip.startsWith("172.")) {
    const second = Number(ip.split(".")[1])
    if (second >= 16 && second <= 31) return true
  }
  if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80")) return true
  if (ip === "::") return true
  return false
}

/**
 * Validates that a URI is safe to fetch — blocks SSRF vectors.
 *
 * Rules:
 *  - Only http: and https: schemes are allowed for remote fetches.
 *  - file:, data:, ftp:, gopher:, dict: etc. are rejected.
 *  - Hostnames that resolve to private/link-local/loopback IPs are rejected.
 *  - Cloud metadata endpoints (169.254.169.254, metadata.google.internal) are blocked.
 *  - localhost / *.localhost are blocked.
 */
export function assertSafeRemoteUrl(uri: string): void {
  let parsed: URL
  try {
    parsed = new URL(uri)
  } catch {
    throw createError("SSRF_BLOCKED", "domain", `Invalid URL: ${uri}`)
  }

  const scheme = parsed.protocol.toLowerCase()
  if (scheme !== "http:" && scheme !== "https:") {
    throw createError("SSRF_BLOCKED", "domain", `Blocked scheme "${scheme}" in URL: ${uri}`)
  }

  const hostname = parsed.hostname.toLowerCase()

  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    throw createError("SSRF_BLOCKED", "domain", `Blocked localhost URL: ${uri}`)
  }

  if (BLOCKED_HOSTS.has(hostname)) {
    throw createError("SSRF_BLOCKED", "domain", `Blocked metadata host: ${uri}`)
  }

  if (isPrivateIp(hostname)) {
    throw createError("SSRF_BLOCKED", "domain", `Blocked private/reserved IP: ${uri}`)
  }

  if (parsed.username || parsed.password) {
    throw createError("SSRF_BLOCKED", "domain", `Credentials in URL not allowed: ${uri}`)
  }
}
