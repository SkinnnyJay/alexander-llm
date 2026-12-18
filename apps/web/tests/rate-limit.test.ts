import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { clientRateLimitKey } from "../lib/server/api-rate-limit"
import { createSessionCookie } from "../lib/server/auth"
import { checkRateLimit, resetRateLimitStore } from "../lib/server/rate-limit"

const SESSION_SECRET = "s".repeat(40)

describe("rate-limit", () => {
  beforeEach(() => {
    resetRateLimitStore()
    delete process.env.COMP_TRUST_PROXY
  })

  it("allows under the limit", () => {
    const result = checkRateLimit("1.2.3.4", { maxRequests: 5 })
    expect(result.allowed).toBe(true)
  })

  it("blocks over the limit", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("1.2.3.4", { maxRequests: 5 })
    }
    const result = checkRateLimit("1.2.3.4", { maxRequests: 5 })
    expect(result.allowed).toBe(false)
  })

  it("isolates per key", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("1.1.1.1", { maxRequests: 5 })
    }
    const blocked = checkRateLimit("1.1.1.1", { maxRequests: 5 })
    const other = checkRateLimit("2.2.2.2", { maxRequests: 5 })
    expect(blocked.allowed).toBe(false)
    expect(other.allowed).toBe(true)
  })

  it("uses defaults", () => {
    const result = checkRateLimit("5.5.5.5")
    expect(result.allowed).toBe(true)
  })
})

describe("clientRateLimitKey", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  beforeEach(() => {
    delete process.env.COMP_TRUST_PROXY
    vi.stubEnv("COMP_DATA_DIR", mkdtempSync(join(tmpdir(), "comp-rl-")))
  })

  it("ignores spoofable X-Forwarded-For without COMP_TRUST_PROXY", () => {
    const req = new NextRequest("http://localhost/api/search", {
      headers: { "x-forwarded-for": "9.9.9.9" },
    })
    expect(clientRateLimitKey(req)).toBe("anon")
  })

  it("buckets an unsigned session cookie with anonymous clients", () => {
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", "secret")
    vi.stubEnv("COMP_SESSION_SECRET", SESSION_SECRET)
    const req = new NextRequest("http://localhost/api/auth/login", {
      headers: { cookie: "comp_session=junk-1" },
    })
    expect(clientRateLimitKey(req)).toBe("anon")
  })

  it("buckets a signed session cookie on its own", () => {
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", "secret")
    vi.stubEnv("COMP_SESSION_SECRET", SESSION_SECRET)
    const value = createSessionCookie().split(";")[0]?.split("=").slice(1).join("=") ?? ""
    const req = new NextRequest("http://localhost/api/search", {
      headers: { cookie: `comp_session=${value}` },
    })
    expect(clientRateLimitKey(req)).toBe(`s:${value.split("|")[3]}`)
  })

  it("honors X-Forwarded-For when COMP_TRUST_PROXY=1", () => {
    process.env.COMP_TRUST_PROXY = "1"
    const req = new NextRequest("http://localhost/api/search", {
      headers: { "x-forwarded-for": "9.9.9.9, 1.1.1.1" },
    })
    expect(clientRateLimitKey(req)).toBe("ip:9.9.9.9")
  })
})

describe("clientRateLimitKey per connection", () => {
  afterEach(() => {
    delete process.env.COMP_INTERNAL_ADDR_HEADER
    vi.unstubAllEnvs()
  })

  it("keys cookieless clients on the stamped socket address", () => {
    process.env.COMP_INTERNAL_ADDR_HEADER = "x-test-addr"
    const a = new NextRequest("http://localhost/api/auth/login", {
      headers: { "x-test-addr": "10.0.0.1" },
    })
    const b = new NextRequest("http://localhost/api/auth/login", {
      headers: { "x-test-addr": "10.0.0.2" },
    })
    expect(clientRateLimitKey(a)).toBe("addr:10.0.0.1")
    expect(clientRateLimitKey(b)).toBe("addr:10.0.0.2")
  })

  it("ignores an address header when no stamp is installed", () => {
    const req = new NextRequest("http://localhost/api/search", {
      headers: { "x-comp-client-addr": "10.0.0.9" },
    })
    expect(clientRateLimitKey(req)).toBe("anon")
  })
})
