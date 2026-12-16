import dns from "node:dns"
import { BlockList, isIP } from "node:net"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"

const BLOCKED_HOSTS = new Set(["metadata.google.internal", "metadata.goog"])

const PRIVATE_V4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
]

const NAT64_RANGE = "64:ff9b::/96"
const NAT64_PREFIX_BITS = 96
/** IPv6 is allow-listed: global unicast, plus NAT64 of a public IPv4 address. */
const ALLOWED_V6 = ["2000::/3", NAT64_RANGE]
const BLOCKED_V6 = [
  "2001::/23", // IETF assignments, incl. Teredo
  "2001:db8::/32", // documentation
  "2002::/16", // 6to4, embeds an IPv4 address
  "3fff::/20", // documentation
]

const IPV4 = "ipv4"
const IPV6 = "ipv6"
const IP_VERSION_4 = 4
const IP_VERSION_6 = 6

function parseCidr(cidr: string): [network: string, prefix: number] {
  const [network = "", prefix = ""] = cidr.split("/")
  return [network, Number(prefix)]
}

const blockedV4 = new BlockList()
const allowedV6 = new BlockList()
const blockedV6 = new BlockList()

for (const cidr of ALLOWED_V6) allowedV6.addSubnet(...parseCidr(cidr), IPV6)
for (const cidr of PRIVATE_V4) {
  const [network, prefix] = parseCidr(cidr)
  blockedV4.addSubnet(network, prefix, IPV4)
  blockedV6.addSubnet(`64:ff9b::${network}`, NAT64_PREFIX_BITS + prefix, IPV6)
}
for (const cidr of BLOCKED_V6) blockedV6.addSubnet(...parseCidr(cidr), IPV6)

export function blockedError(message: string) {
  return createError(ErrorCodes.SSRF_BLOCKED, ErrorKinds.domain, message)
}

export function stripBrackets(host: string): string {
  return host.replace(/^\[|\]$/g, "")
}

/**
 * Returns true when `raw` is an IP address that should never be fetched: private,
 * loopback, link-local, cloud metadata, multicast or otherwise reserved, including
 * IPv4-mapped and other IPv6 forms. Returns false for hostnames.
 */
export function isPrivateIp(raw: string): boolean {
  const [ip = ""] = stripBrackets(raw).split("%")
  switch (isIP(ip)) {
    case IP_VERSION_4:
      return blockedV4.check(ip, IPV4)
    case IP_VERSION_6:
      return !allowedV6.check(ip, IPV6) || blockedV6.check(ip, IPV6)
    default:
      return false
  }
}

function parseUrl(uri: string): URL {
  try {
    return new URL(uri)
  } catch {
    throw blockedError(`Invalid URL: ${uri}`)
  }
}

/** Why the host may not be fetched, or null when it may. */
function blockedHostReason(hostname: string): string | null {
  if (hostname === "localhost" || hostname.endsWith(".localhost")) return "localhost URL"
  if (BLOCKED_HOSTS.has(hostname)) return "metadata host"
  return isPrivateIp(hostname) ? "private/reserved IP" : null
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
  const parsed = parseUrl(uri)

  const scheme = parsed.protocol.toLowerCase()
  if (scheme !== "http:" && scheme !== "https:") {
    throw blockedError(`Blocked scheme "${scheme}" in URL: ${uri}`)
  }

  const reason = blockedHostReason(parsed.hostname.toLowerCase().replace(/\.+$/, ""))
  if (reason) throw blockedError(`Blocked ${reason}: ${uri}`)

  if (parsed.username || parsed.password) {
    throw blockedError(`Credentials in URL not allowed: ${uri}`)
  }
}

/** A resolved address, as `dns.promises.lookup(host, { all: true })` returns it. */
export interface ResolvedAddress {
  address: string
  family: number
}

/** How a hostname is resolved and which addresses may be used; tests replace both. */
export interface AddressPolicy {
  resolve?: (hostname: string) => Promise<ResolvedAddress[]>
  isBlocked?: (address: string) => boolean
}

function systemResolve(hostname: string): Promise<ResolvedAddress[]> {
  return dns.promises.lookup(hostname, { all: true })
}

/**
 * Resolves `hostname` once and returns its addresses, or throws when the lookup fails,
 * returns nothing, or returns any private/reserved address. Connecting to the returned
 * addresses (and only those) is what closes the DNS rebinding gap.
 */
export async function resolvePublicAddresses(
  hostname: string,
  uri: string,
  policy: AddressPolicy = {},
): Promise<ResolvedAddress[]> {
  const { resolve = systemResolve, isBlocked = isPrivateIp } = policy
  let addresses: ResolvedAddress[]
  try {
    addresses = await resolve(hostname)
  } catch {
    addresses = []
  }
  if (addresses.length === 0) {
    throw blockedError(`DNS lookup failed for "${hostname}": ${uri}`)
  }
  for (const entry of addresses) {
    if (isBlocked(entry.address)) {
      throw blockedError(`DNS resolved "${hostname}" to private address ${entry.address}: ${uri}`)
    }
  }
  return addresses
}

/**
 * Async SSRF check: runs sync scheme/host checks, then resolves the hostname via DNS
 * and rejects if any resolved address is in a private/reserved range, or if the
 * lookup fails or returns nothing. This only checks: a later connection resolves again,
 * so fetches go through `safeFetch`, which connects to the address it checked.
 */
export async function assertSafeRemoteUrlAsync(uri: string): Promise<void> {
  assertSafeRemoteUrl(uri)
  const hostname = stripBrackets(new URL(uri).hostname.toLowerCase())
  // A literal address was already checked above; there is nothing to look up.
  if (isIP(hostname)) return
  await resolvePublicAddresses(hostname, uri)
}
