import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  COOKIE_NAME,
  clearSessionCookie,
  createSessionCookie,
  isPublicMode,
  revokeSessionCookie,
  verifyPassword,
  verifySessionCookie,
} from "../lib/server/auth"

describe("auth", () => {
  const TEST_PASSWORD = "test-secret-123"

  beforeEach(() => {
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", TEST_PASSWORD)
    vi.stubEnv("COMP_SESSION_SECRET", "k".repeat(40))
    vi.stubEnv("COMP_DATA_DIR", mkdtempSync(join(tmpdir(), "comp-auth-")))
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
      const forged = `${COOKIE_NAME}=ok|${Date.now() + 60_000}|${Date.now()}|abc|deadbeef`
      expect(verifySessionCookie(forged)).toBe(false)
    })

    it("verifies a valid cookie", () => {
      const setCookie = createSessionCookie()
      const [value = ""] = setCookie.split(";")
      const cookieHeader = value
      expect(verifySessionCookie(cookieHeader)).toBe(true)
    })

    it("rejects tampered cookie", () => {
      const setCookie = createSessionCookie()
      const [value = ""] = setCookie.split(";")
      const tampered = `${value.slice(0, -4)}aaaa`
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
      const [value = ""] = setCookie.split(";")
      vi.advanceTimersByTime(25 * 60 * 60 * 1000)
      expect(verifySessionCookie(value)).toBe(false)
      vi.useRealTimers()
    })

    it("lasts one day", () => {
      expect(createSessionCookie()).toContain("Max-Age=86400")
    })

    it("is signed with the session secret, not the password", () => {
      const [value = ""] = createSessionCookie().split(";")
      expect(verifySessionCookie(value)).toBe(true)
      vi.stubEnv("COMP_SESSION_SECRET", "z".repeat(40))
      expect(verifySessionCookie(value)).toBe(false)
    })

    it("stops working after logout revokes it, but not other sessions", () => {
      const [first = ""] = createSessionCookie().split(";")
      const [second = ""] = createSessionCookie().split(";")
      expect(verifySessionCookie(first)).toBe(true)
      revokeSessionCookie(first)
      expect(verifySessionCookie(first)).toBe(false)
      expect(verifySessionCookie(second)).toBe(true)
    })

    it("stops working after the password changes", () => {
      vi.useFakeTimers()
      const [value = ""] = createSessionCookie().split(";")
      expect(verifySessionCookie(value)).toBe(true)
      vi.advanceTimersByTime(1000)
      vi.stubEnv("COMP_WEB_AUTH_PASSWORD", "a-new-password")
      expect(verifySessionCookie(value)).toBe(false)
      const [fresh = ""] = createSessionCookie().split(";")
      expect(verifySessionCookie(fresh)).toBe(true)
      vi.useRealTimers()
    })

    it("clears cookie", () => {
      const cookie = clearSessionCookie()
      expect(cookie).toContain("Max-Age=0")
    })
  })
})

describe("verifyPassword with other lengths", () => {
  it("rejects shorter and longer guesses without leaking length", () => {
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", "twelve-chars!")
    expect(verifyPassword("twelve-chars")).toBe(false)
    expect(verifyPassword("twelve-chars!!")).toBe(false)
    expect(verifyPassword("twelve-chars!")).toBe(true)
    vi.unstubAllEnvs()
  })
})
