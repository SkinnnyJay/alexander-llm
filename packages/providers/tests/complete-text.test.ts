import { describe, it, expect, afterEach, vi } from "vitest"
import { completeText } from "../src/complete-text"

vi.mock("ai", () => ({
  generateText: vi.fn().mockResolvedValue({ text: "mocked response" }),
}))

describe("completeText", () => {
  afterEach(() => {
    delete process.env["OPENAI_API_KEY"]
    delete process.env["ANTHROPIC_API_KEY"]
    delete process.env["COMP_LLM_PROVIDER"]
  })

  it("throws when no LLM API keys are configured", async () => {
    delete process.env["OPENAI_API_KEY"]
    delete process.env["ANTHROPIC_API_KEY"]
    await expect(
      completeText({ role: "compiler", system: "sys", user: "hi", config: {} }),
    ).rejects.toThrow(/No LLM API keys/)
  })

  it("returns text when OPENAI_API_KEY is set", async () => {
    process.env["OPENAI_API_KEY"] = "sk-test-key"
    const result = await completeText({ role: "compiler", system: "sys", user: "hi", config: {} })
    expect(result).toBe("mocked response")
  })
})
