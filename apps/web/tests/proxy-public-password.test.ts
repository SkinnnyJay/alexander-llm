import { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

async function publicProxy(password: string, path = "/api/search") {
  vi.resetModules()
  vi.stubEnv("COMP_PUBLIC_MODE", "1")
  vi.stubEnv("COMP_WEB_AUTH_PASSWORD", password)
  const { proxy } = await import("../proxy")
  return proxy(
    new NextRequest(`http://localhost:3000${path}`, { headers: { host: "localhost:3000" } }),
  )
}

describe("proxy in public mode", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("refuses to serve with a password shorter than 12 characters", async () => {
    const res = await publicProxy("short-pw")
    expect(res.status).toBe(503)
    expect(((await res.json()) as { error: string }).error).toContain("at least 12")
  })

  it("asks a long enough password's visitor to log in", async () => {
    expect((await publicProxy("a-long-enough-password")).status).toBe(401)
  })

  it.each(["/vault/secret.png", "/api/vault-file/x.svg", "/research/a.ico", "/x/y.jpg"])(
    "does not treat %s as a public static file",
    async (path) => {
      expect([307, 401]).toContain((await publicProxy("a-long-enough-password", path)).status)
    },
  )

  it("still serves Next build assets and the favicon without a session", async () => {
    expect((await publicProxy("a-long-enough-password", "/_next/static/a.js")).status).toBe(200)
    expect((await publicProxy("a-long-enough-password", "/favicon.ico")).status).toBe(200)
  })
})
