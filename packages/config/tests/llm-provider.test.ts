import { afterEach, describe, expect, it } from "vitest"
import { resolveLlmProvider } from "../src/llm-options"
import type { ParsedEnv } from "../src/schema"

const base: ParsedEnv = {}

describe("resolveLlmProvider", () => {
  afterEach(() => {
    delete process.env.OPENAI_API_KEY
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.COMP_LLM_PROVIDER
  })

  it("returns null when no keys", () => {
    expect(resolveLlmProvider(base)).toBeNull()
  })

  it("picks openai when only OPENAI_API_KEY is set", () => {
    const env: ParsedEnv = { ...base, OPENAI_API_KEY: "sk-test" }
    expect(resolveLlmProvider(env)).toBe("openai")
  })

  it("picks anthropic when only ANTHROPIC_API_KEY is set", () => {
    const env: ParsedEnv = { ...base, ANTHROPIC_API_KEY: "sk-ant-test" }
    expect(resolveLlmProvider(env)).toBe("anthropic")
  })

  it("requires COMP_LLM_PROVIDER when both keys are set", () => {
    const env: ParsedEnv = {
      ...base,
      OPENAI_API_KEY: "a",
      ANTHROPIC_API_KEY: "b",
    }
    expect(() => resolveLlmProvider(env)).toThrow(/COMP_LLM_PROVIDER/)
  })

  it("honors COMP_LLM_PROVIDER when both keys are set", () => {
    const env: ParsedEnv = {
      ...base,
      OPENAI_API_KEY: "a",
      ANTHROPIC_API_KEY: "b",
      COMP_LLM_PROVIDER: "anthropic",
    }
    expect(resolveLlmProvider(env)).toBe("anthropic")
  })
})
