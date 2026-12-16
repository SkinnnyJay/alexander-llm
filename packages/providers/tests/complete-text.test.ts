import { describe, it, expect, afterEach, vi } from "vitest"
import { fileURLToPath } from "url"
import { generateText } from "ai"
import { loadCompendiumConfig } from "@alexander-llm/config"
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

  it("sends a Claude model and no temperature when only ANTHROPIC_API_KEY is set", async () => {
    process.env["ANTHROPIC_API_KEY"] = "sk-ant-test"
    const config = loadCompendiumConfig(fileURLToPath(new URL(".", import.meta.url)))
    await completeText({ role: "answer", system: "sys", user: "hi", config })
    const call = vi.mocked(generateText).mock.lastCall![0]
    expect((call.model as { modelId: string }).modelId).toMatch(/^claude-/)
    expect(call.temperature).toBeUndefined()
  })

  it("keeps temperature for a Claude model override that supports it", async () => {
    process.env["ANTHROPIC_API_KEY"] = "sk-ant-test"
    process.env["COMP_ANSWER_MODEL"] = "claude-sonnet-4-6"
    await completeText({ role: "answer", system: "sys", user: "hi", config: {} })
    delete process.env["COMP_ANSWER_MODEL"]
    expect(vi.mocked(generateText).mock.lastCall![0].temperature).toBe(0.3)
  })

  it("supports the debate role", async () => {
    process.env["OPENAI_API_KEY"] = "sk-test-key"
    await expect(completeText({ role: "debate", system: "sys", user: "hi", config: {} })).resolves.toBe(
      "mocked response",
    )
  })
})
