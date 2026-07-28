import { describe, it, expect, beforeEach } from "vitest"
import { checkRateLimit, resetRateLimitStore } from "../lib/server/rate-limit"

describe("rate-limit", () => {
  beforeEach(() => {
    resetRateLimitStore()
  })

  it("allows requests under the limit", () => {
    const result = checkRateLimit("1.2.3.4", { maxRequests: 5 })
    expect(result.allowed).toBe(true)
    expect(result.remaining).toBe(4)
  })

  it("blocks after max requests", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("1.2.3.4", { maxRequests: 5 })
    }
    const result = checkRateLimit("1.2.3.4", { maxRequests: 5 })
    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
    expect(result.resetMs).toBeGreaterThan(0)
  })

  it("tracks IPs independently", () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit("1.1.1.1", { maxRequests: 5 })
    }
    const blocked = checkRateLimit("1.1.1.1", { maxRequests: 5 })
    const other = checkRateLimit("2.2.2.2", { maxRequests: 5 })
    expect(blocked.allowed).toBe(false)
    expect(other.allowed).toBe(true)
  })

  it("uses default 60/min when no opts", () => {
    const result = checkRateLimit("5.5.5.5")
    expect(result.allowed).toBe(true)
    expect(result.remaining).toBe(59)
  })
})
