import dns from "node:dns"
import { BlockList, isIP } from "node:net"
import { createError } from "@alexander-llm/errors"

const BLOCKED_HOSTS = new Set(["metadata.google.internal", "metadata.goog"])

const PRIVATE_V4: [string, number][] = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
]

const blockedV4 = new BlockList()
/** IPv6 is allow-listed: global unicast, plus NAT64 (64:ff9b::/96) of a public IPv4 address. */
const allowedV6 = new BlockList()
const blockedV6 = new BlockList()

allowedV6.addSubnet("2000::", 3, "ipv6")
allowedV6.addSubnet("64:ff9b::", 96, "ipv6")
for (const [net, prefix] of PRIVATE_V4) {
  blockedV4.addSubnet(net, prefix, "ipv4")
  blockedV6.addSubnet(`64:ff9b::${net}`, 96 + prefix, "ipv6")
}
blockedV6.addSubnet("2001::", 23, "ipv6") // IETF assignments, incl. Teredo
blockedV6.addSubnet("2001:db8::", 32, "ipv6") // documentation
blockedV6.addSubnet("2002::", 16, "ipv6") // 6to4, embeds an IPv4 address
blockedV6.addSubnet("3fff::", 20, "ipv6") // documentation

function stripBrackets(host: string): string {
  return host.replace(/^\[|\]$/g, "")
}

/**
 * Returns true when `raw` is an IP address that should never be fetched: private,
 * loopback, link-local, cloud metadata, multicast or otherwise reserved, including
 * IPv4-mapped and other IPv6 forms. Returns false for hostnames.
 */
export function isPrivateIp(raw: string): boolean {
  const ip = stripBrackets(raw).split("%")[0]!
  switch (isIP(ip)) {
    case 4:
      return blockedV4.check(ip, "ipv4")
    case 6:
      return !allowedV6.check(ip, "ipv6") || blockedV6.check(ip, "ipv6")
    default:
      return false
  }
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

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, "")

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

/**
 * Async SSRF check: runs sync scheme/host checks, then resolves the hostname via DNS
 * and rejects if any resolved address is in a private/reserved range, or if the
 * lookup fails or returns nothing.
 */
export async function assertSafeRemoteUrlAsync(uri: string): Promise<void> {
  assertSafeRemoteUrl(uri)

  const parsed = new URL(uri)
  const hostname = parsed.hostname.toLowerCase()

  // A literal address was already checked above; there is nothing to look up.
  if (isIP(stripBrackets(hostname))) return

  let addresses: { address: string; family: number }[]
  try {
    addresses = await dns.promises.lookup(hostname, { all: true })
  } catch {
    addresses = []
  }
  if (addresses.length === 0) {
    throw createError("SSRF_BLOCKED", "domain", `DNS lookup failed for "${hostname}": ${uri}`)
  }

  for (const entry of addresses) {
    if (isPrivateIp(entry.address)) {
      throw createError(
        "SSRF_BLOCKED",
        "domain",
        `DNS resolved "${hostname}" to private address ${entry.address}: ${uri}`,
      )
    }
  }
}
