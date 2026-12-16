import { createAnthropic } from "@ai-sdk/anthropic"
import { createOpenAI } from "@ai-sdk/openai"
import type { CompendiumConfig } from "@alexander-llm/config"
import { getLlmOptions, type LlmRole, parseEnv, resolveLlmProvider } from "@alexander-llm/config"
import { generateText } from "ai"

export interface CompleteTextParams {
  role: LlmRole
  system: string
  user: string
  config: CompendiumConfig
}

export async function completeText(params: CompleteTextParams): Promise<string> {
  const env = parseEnv()
  const provider = resolveLlmProvider(env)
  if (!provider) {
    throw new Error("No LLM API keys configured")
  }
  const opts = getLlmOptions(params.role, params.config, provider)

  if (provider === "openai") {
    const key = env.OPENAI_API_KEY
    if (!key) throw new Error("OPENAI_API_KEY missing")
    const openai = createOpenAI({ apiKey: key })
    const { text } = await generateText({
      model: openai(opts.model),
      instructions: params.system,
      prompt: params.user,
      temperature: opts.temperature,
      maxOutputTokens: opts.maxTokens,
    })
    return text
  }

  const key = env.ANTHROPIC_API_KEY
  if (!key) throw new Error("ANTHROPIC_API_KEY missing")
  const anthropic = createAnthropic({ apiKey: key })
  const { text } = await generateText({
    model: anthropic(opts.model),
    instructions: params.system,
    prompt: params.user,
    ...(opts.model.includes("claude-haiku-5-5") ? {} : { temperature: opts.temperature }),
    maxOutputTokens: opts.maxTokens,
  })
  return text
}
