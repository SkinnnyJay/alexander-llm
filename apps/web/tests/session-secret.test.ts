import { mkdtempSync, readFileSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getSessionSecret, resetSessionSecretCache } from "../lib/server/session-secret"

describe("getSessionSecret", () => {
  let dir = ""

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "comp-secret-"))
    vi.stubEnv("COMP_DATA_DIR", dir)
    vi.stubEnv("COMP_SESSION_SECRET", "")
    vi.stubEnv("COMP_PUBLIC_MODE", "")
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", "web-password")
    resetSessionSecretCache()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("uses COMP_SESSION_SECRET when set", () => {
    vi.stubEnv("COMP_SESSION_SECRET", "x".repeat(40))
    expect(getSessionSecret()).toBe("x".repeat(40))
  })

  it("refuses a short secret and one equal to the password", () => {
    vi.stubEnv("COMP_SESSION_SECRET", "short")
    expect(() => getSessionSecret()).toThrow("at least 32")
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", "p".repeat(40))
    vi.stubEnv("COMP_SESSION_SECRET", "p".repeat(40))
    expect(() => getSessionSecret()).toThrow("must differ")
  })

  it("is required in public mode and never falls back to the password", () => {
    vi.stubEnv("COMP_PUBLIC_MODE", "1")
    expect(() => getSessionSecret()).toThrow("required in public mode")
  })

  it("generates and persists a private secret in local mode", () => {
    const first = getSessionSecret()
    expect(first).toHaveLength(64)
    expect(first).not.toContain("web-password")
    const file = join(dir, "session-secret")
    expect(readFileSync(file, "utf-8")).toBe(first)
    expect(statSync(file).mode & 0o777).toBe(0o600)
    resetSessionSecretCache()
    expect(getSessionSecret()).toBe(first)
  })
})
