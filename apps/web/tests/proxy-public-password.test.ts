import { NextRequest } from "next/server"
import { afterEach, describe, expect, it, vi } from "vitest"

async function publicProxy(password: string) {
  vi.resetModules()
  vi.stubEnv("COMP_PUBLIC_MODE", "1")
  vi.stubEnv("COMP_WEB_AUTH_PASSWORD", password)
  const { proxy } = await import("../proxy")
  return proxy(
    new NextRequest("http://localhost:3000/api/search", { headers: { host: "localhost:3000" } }),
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
})
