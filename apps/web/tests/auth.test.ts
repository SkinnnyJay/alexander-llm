import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import {
  createSessionCookie,
  clearSessionCookie,
  verifySessionCookie,
  verifyPassword,
  isPublicMode,
  COOKIE_NAME,
} from "../lib/server/auth"

describe("auth", () => {
  const TEST_PASSWORD = "test-secret-123"

  beforeEach(() => {
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", TEST_PASSWORD)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  describe("isPublicMode", () => {
    it("returns false when COMP_PUBLIC_MODE is unset", () => {
      vi.stubEnv("COMP_PUBLIC_MODE", "")
      expect(isPublicMode()).toBe(false)
    })

    it("returns true when COMP_PUBLIC_MODE=1", () => {
      vi.stubEnv("COMP_PUBLIC_MODE", "1")
      expect(isPublicMode()).toBe(true)
    })
  })

  describe("verifyPassword", () => {
    it("accepts correct password", () => {
      expect(verifyPassword(TEST_PASSWORD)).toBe(true)
    })

    it("rejects wrong password", () => {
      expect(verifyPassword("wrong")).toBe(false)
    })

    it("rejects empty string", () => {
      expect(verifyPassword("")).toBe(false)
    })
  })

  describe("session cookie", () => {
    it("creates a valid cookie string", () => {
      const cookie = createSessionCookie()
      expect(cookie).toContain(`${COOKIE_NAME}=`)
      expect(cookie).toContain("HttpOnly")
      expect(cookie).toContain("Path=/")
      expect(cookie).toContain("SameSite=Lax")
    })

    it("adds Secure flag in public mode", () => {
      vi.stubEnv("COMP_PUBLIC_MODE", "1")
      const cookie = createSessionCookie()
      expect(cookie).toContain("Secure")
    })

    it("rejects forged cookie missing valid HMAC", () => {
      const forged = `${COOKIE_NAME}=ok|${Date.now() + 60_000}|deadbeef`
      expect(verifySessionCookie(forged)).toBe(false)
    })

    it("verifies a valid cookie", () => {
      const setCookie = createSessionCookie()
      const value = setCookie.split(";")[0]!
      const cookieHeader = value
      expect(verifySessionCookie(cookieHeader)).toBe(true)
    })

    it("rejects tampered cookie", () => {
      const setCookie = createSessionCookie()
      const value = setCookie.split(";")[0]!
      const tampered = value.slice(0, -4) + "aaaa"
      expect(verifySessionCookie(tampered)).toBe(false)
    })

    it("rejects null cookie header", () => {
      expect(verifySessionCookie(null)).toBe(false)
    })

    it("rejects empty cookie header", () => {
      expect(verifySessionCookie("")).toBe(false)
    })

    it("rejects expired cookie", () => {
      vi.useFakeTimers()
      const setCookie = createSessionCookie()
      const value = setCookie.split(";")[0]!
      vi.advanceTimersByTime(8 * 24 * 60 * 60 * 1000) // 8 days
      expect(verifySessionCookie(value)).toBe(false)
      vi.useRealTimers()
    })

    it("clears cookie", () => {
      const cookie = clearSessionCookie()
      expect(cookie).toContain("Max-Age=0")
    })
  })
})
