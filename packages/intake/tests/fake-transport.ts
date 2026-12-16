import type { LookupAddress } from "node:dns"
import { EventEmitter } from "node:events"
import http from "node:http"
import https from "node:https"
import type { LookupFunction } from "node:net"
import { Readable } from "node:stream"
import { vi } from "vitest"

export type Route = () => { status?: number; headers?: Record<string, string>; body?: string }

/** One simulated connection: the URL asked for and the address the socket was given. */
export interface Connection {
  url: string
  address: string
}

interface RequestOptions {
  protocol: string
  hostname: string
  port: string
  path: string
  headers: Record<string, string>
  lookup: LookupFunction
}

function respond(route: Route): http.IncomingMessage {
  const { status = 200, headers = {}, body = "<p>secret</p>" } = route()
  const res = Readable.from([Buffer.from(body)]) as unknown as http.IncomingMessage
  res.statusCode = status
  res.statusMessage = ""
  res.rawHeaders = Object.entries(headers).flat()
  return res
}

/**
 * Replaces `http.request` and `https.request` with a transport that never opens a socket.
 * Like `net.connect`, it asks the request's `lookup` for the address to connect to, so
 * the DNS check under test runs exactly where a real connection would run it.
 */
export function stubTransport(routes: Record<string, Route>): Connection[] {
  const connections: Connection[] = []
  const fake = (options: RequestOptions) => {
    const req = Object.assign(new EventEmitter(), {
      end() {
        const host = options.port ? `${options.hostname}:${options.port}` : options.hostname
        const url = `${options.protocol}//${host}${options.path}`
        options.lookup(options.hostname, { all: true }, (error, addresses) => {
          if (error) return req.emit("error", error)
          const [first] = addresses as LookupAddress[]
          connections.push({ url, address: first?.address ?? "" })
          req.emit("response", respond(routes[url] ?? (() => ({}))))
        })
      },
    })
    return req
  }
  vi.spyOn(http, "request").mockImplementation(fake as never)
  vi.spyOn(https, "request").mockImplementation(fake as never)
  return connections
}

export const redirect =
  (location: string): Route =>
  () => ({ status: 302, headers: { location } })
