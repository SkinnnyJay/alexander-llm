import { describe, expect, it } from "vitest"
import { AppErrorSchema, createError } from "../src/index"

describe("AppErrorSchema", () => {
  it("parses a valid error object", () => {
    const result = AppErrorSchema.safeParse({
      code: "VAULT_NOT_INITIALIZED",
      kind: "infra",
      message: "Vault git repo not found",
    })
    expect(result.success).toBe(true)
  })

  it("rejects missing required fields", () => {
    const result = AppErrorSchema.safeParse({ code: "X" })
    expect(result.success).toBe(false)
  })
})

describe("createError", () => {
  it("returns a typed AppError with all fields", () => {
    const err = createError("VAULT_NOT_INITIALIZED", "infra", "not found")
    expect(err.code).toBe("VAULT_NOT_INITIALIZED")
    expect(err.kind).toBe("infra")
    expect(err.message).toBe("not found")
  })
})
