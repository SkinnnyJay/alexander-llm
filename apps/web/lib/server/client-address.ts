import { randomBytes } from "node:crypto"
import http from "node:http"

const HEADER_ENV = "COMP_INTERNAL_ADDR_HEADER"
const HEADER_SUFFIX_BYTES = 8
let installed = false

/**
 * Name of the header that carries the socket address of the caller, or undefined when the
 * stamp is not installed. The name is random per process, so a client cannot guess it, and
 * the stamp overwrites any header of that name a client did send.
 */
export function clientAddressHeader(): string | undefined {
  return process.env[HEADER_ENV] || undefined
}

/** Reads the stamped socket address from request headers. */
export function stampedClientAddress(headers: Headers): string | undefined {
  const name = clientAddressHeader()
  return name ? headers.get(name) || undefined : undefined
}

/**
 * Next.js route handlers cannot see the TCP socket, so stamp each incoming request with
 * the remote address before Next builds its Request. Call once at server start.
 */
export function installClientAddressStamp(): void {
  if (installed) return
  installed = true
  const name = `x-comp-addr-${randomBytes(HEADER_SUFFIX_BYTES).toString("hex")}`
  process.env[HEADER_ENV] = name
  const originalEmit = http.Server.prototype.emit
  http.Server.prototype.emit = function emit(
    this: http.Server,
    event: string | symbol,
    ...args: unknown[]
  ) {
    if (event === "request") {
      const req = args[0] as http.IncomingMessage
      req.headers[name] = req.socket.remoteAddress ?? ""
    }
    return originalEmit.call(this, event, ...args)
  } as typeof originalEmit
}
