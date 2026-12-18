import { mkdtempSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { POST } from "../app/api/auth/login/route"
import { resetLoginThrottle } from "../lib/server/login-throttle"
import { resetRateLimitStore } from "../lib/server/rate-limit"

const PASSWORD = "correct horse battery"

function login(password: string, from: string) {
  return POST(
    new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": from },
      body: JSON.stringify({ password }),
    }),
  )
}

describe("login failure throttle", () => {
  beforeEach(() => {
    resetRateLimitStore()
    resetLoginThrottle()
    vi.stubEnv("COMP_PUBLIC_MODE", "1")
    vi.stubEnv("COMP_TRUST_PROXY", "1")
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", PASSWORD)
    vi.stubEnv("COMP_SESSION_SECRET", "k".repeat(40))
    vi.stubEnv("COMP_DATA_DIR", mkdtempSync(join(tmpdir(), "comp-login-")))
  })
  afterEach(() => vi.unstubAllEnvs())

  it("locks an address out after five failures, even for the right password", async () => {
    for (let i = 0; i < 5; i++) expect((await login("wrong", "9.9.9.9")).status).toBe(401)
    const locked = await login(PASSWORD, "9.9.9.9")
    expect(locked.status).toBe(429)
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0)
  })

  it("keeps other addresses working", async () => {
    for (let i = 0; i < 5; i++) await login("wrong", "9.9.9.9")
    expect((await login(PASSWORD, "8.8.8.8")).status).toBe(200)
  })

  it("does not count successful logins", async () => {
    for (let i = 0; i < 10; i++) expect((await login(PASSWORD, "7.7.7.7")).status).toBe(200)
  })
})
