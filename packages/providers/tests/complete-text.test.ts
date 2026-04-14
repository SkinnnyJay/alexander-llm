import { describe, it, expect, afterEach } from "vitest"
import { completeText } from "../src/complete-text"

describe("completeText", () => {
  const backup = { ...process.env }

  afterEach(() => {
    process.env = { ...backup }
    delete process.env.OPENAI_API_KEY
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.COMP_LLM_PROVIDER
  })

  it("throws when no LLM API keys are configured", async () => {
    delete process.env.OPENAI_API_KEY
    delete process.env.ANTHROPIC_API_KEY
    await expect(
      completeText({ role: "compiler", system: "sys", user: "hi", config: {} }),
    ).rejects.toThrow(/No LLM API keys/)
  })
})
