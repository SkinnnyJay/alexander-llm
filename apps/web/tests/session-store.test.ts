import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createSessionCookie, verifySessionCookie } from "../lib/server/auth"

describe("session revocation state", () => {
  let dir = ""
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "comp-sessions-"))
    vi.stubEnv("COMP_WEB_AUTH_PASSWORD", "test-secret-1234")
    vi.stubEnv("COMP_SESSION_SECRET", "k".repeat(40))
    vi.stubEnv("COMP_DATA_DIR", dir)
  })
  afterEach(() => vi.unstubAllEnvs())

  it("revokes existing sessions when the state file is corrupt", async () => {
    const cookie = createSessionCookie().split(";")[0] ?? ""
    expect(verifySessionCookie(cookie)).toBe(true)
    writeFileSync(join(dir, "sessions.json"), "{not json")
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(verifySessionCookie(cookie)).toBe(false)
    const fresh = createSessionCookie().split(";")[0] ?? ""
    expect(verifySessionCookie(fresh)).toBe(true)
  })
})
