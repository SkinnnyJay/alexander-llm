import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import type { CompendiumConfig } from "./schema"
import { type ParsedEnv, parseEnv } from "./schema"

export type LlmRole = "compiler" | "answer" | "judge" | "verify" | "debate"
export type LlmProvider = "openai" | "anthropic"

const DEFAULT_MODELS: Record<LlmProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-haiku-5-5",
}

const FALLBACK: Record<LlmRole, { model?: string; temperature: number; maxTokens: number }> = {
  compiler: { temperature: 0.2, maxTokens: 8192 },
  answer: { temperature: 0.3, maxTokens: 4096 },
  judge: { temperature: 0, maxTokens: 2048 },
  verify: { temperature: 0, maxTokens: 2048 },
  debate: { temperature: 0.3, maxTokens: 4096 },
}

export function resolveLlmProvider(env: ParsedEnv = parseEnv()): LlmProvider | null {
  const hasO = Boolean(env.OPENAI_API_KEY)
  const hasA = Boolean(env.ANTHROPIC_API_KEY)
  if (hasO && !hasA) return "openai"
  if (hasA && !hasO) return "anthropic"
  if (hasO && hasA) {
    const p = env.COMP_LLM_PROVIDER
    if (!p) {
      throw new Error(
        "Both OPENAI_API_KEY and ANTHROPIC_API_KEY are set; set COMP_LLM_PROVIDER to openai or anthropic.",
      )
    }
    return p
  }
  return null
}

export function getLlmOptions(
  role: LlmRole,
  config: CompendiumConfig,
  provider: LlmProvider,
): { model: string; temperature: number; maxTokens: number } {
  const base = config.llm?.roles?.[role] ?? FALLBACK[role]
  return {
    model:
      process.env[`COMP_${role.toUpperCase()}_MODEL`] ?? base.model ?? DEFAULT_MODELS[provider],
    temperature: base.temperature,
    maxTokens: base.maxTokens,
  }
}

export function getPromptPath(
  role: keyof NonNullable<CompendiumConfig["prompts"]>,
  config: CompendiumConfig,
  repoRoot: string,
): string | undefined {
  const rel = config.prompts?.[role]
  if (!rel) return undefined
  return resolve(repoRoot, rel)
}

export function loadPromptFile(path: string | undefined, fallback: string): string {
  if (path && existsSync(path)) {
    return readFileSync(path, "utf-8").trim()
  }
  return fallback
}
