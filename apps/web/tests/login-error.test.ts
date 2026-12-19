import { describe, expect, it } from "vitest"
import { loginErrorMessage } from "../lib/login-error"

describe("loginErrorMessage", () => {
  it("distinguishes throttling and server errors from a wrong password", () => {
    expect(loginErrorMessage(401)).toBe("Invalid password")
    expect(loginErrorMessage(429)).toMatch(/too many/i)
    expect(loginErrorMessage(500)).toMatch(/server/i)
  })
})
