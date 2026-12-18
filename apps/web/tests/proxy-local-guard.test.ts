import { NextRequest } from "next/server"
import { describe, expect, it } from "vitest"
import { proxy } from "../proxy"

function request(path: string, init: { host: string; method?: string; headers?: HeadersInit }) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: init.method ?? "GET",
    headers: { host: init.host, ...(init.headers as Record<string, string>) },
  })
}

describe("proxy in local mode", () => {
  it.each(["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "localhost"])(
    "serves Host %s",
    (host) => {
      expect(proxy(request("/api/search", { host })).status).toBe(200)
    },
  )

  it.each(["evil.example:3000", "attacker.test", "127.0.0.1.evil.test:3000", "192.168.1.5:3000"])(
    "rejects Host %s (DNS rebinding)",
    (host) => {
      expect(proxy(request("/api/vault-file", { host })).status).toBe(403)
    },
  )

  it("rejects a mutating request from another origin", () => {
    const res = proxy(
      request("/api/ingest", {
        host: "localhost:3000",
        method: "POST",
        headers: { origin: "http://evil.example" },
      }),
    )
    expect(res.status).toBe(403)
  })

  it("rejects a cookie-carrying read from another origin", () => {
    const res = proxy(
      request("/api/search", {
        host: "localhost:3000",
        headers: { origin: "http://localhost:4000", cookie: "comp_session=x" },
      }),
    )
    expect(res.status).toBe(403)
  })

  it("allows same-origin mutations and requests with no Origin", () => {
    const same = request("/api/ingest", {
      host: "localhost:3000",
      method: "POST",
      headers: { origin: "http://localhost:3000" },
    })
    expect(proxy(same).status).toBe(200)
    expect(proxy(request("/api/ingest", { host: "localhost:3000", method: "POST" })).status).toBe(
      200,
    )
  })
})
