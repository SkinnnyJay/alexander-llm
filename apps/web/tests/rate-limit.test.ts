import { describe, it, expect, beforeEach } from "vitest"
import { checkRateLimit, resetRateLimitStore } from "../lib/server/rate-limit"
import { clientRateLimitKey } from "../lib/server/api-rate-limit"
import { NextRequest } from "next/server"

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
  beforeEach(() => {
    delete process.env.COMP_TRUST_PROXY
  })

  it("ignores spoofable X-Forwarded-For without COMP_TRUST_PROXY", () => {
    const req = new NextRequest("http://localhost/api/search", {
      headers: { "x-forwarded-for": "9.9.9.9" },
    })
    expect(clientRateLimitKey(req)).toBe("anon")
  })

  it("honors X-Forwarded-For when COMP_TRUST_PROXY=1", () => {
    process.env.COMP_TRUST_PROXY = "1"
    const req = new NextRequest("http://localhost/api/search", {
      headers: { "x-forwarded-for": "9.9.9.9, 1.1.1.1" },
    })
    expect(clientRateLimitKey(req)).toBe("ip:9.9.9.9")
  })
})
