import { readFileSync, existsSync } from "fs"
import { resolve } from "path"
import type { CompendiumConfig } from "./schema"
import { parseEnv, type ParsedEnv } from "./schema"

export type LlmRole = "compiler" | "answer" | "judge" | "archivist" | "verify"

const FALLBACK: Record<LlmRole, { model: string; temperature: number; maxTokens: number }> = {
  compiler: { model: "gpt-4o-mini", temperature: 0.2, maxTokens: 8192 },
  answer: { model: "gpt-4o-mini", temperature: 0.3, maxTokens: 4096 },
  judge: { model: "gpt-4o-mini", temperature: 0, maxTokens: 2048 },
  archivist: { model: "gpt-4o-mini", temperature: 0.4, maxTokens: 4096 },
  verify: { model: "gpt-4o-mini", temperature: 0, maxTokens: 2048 },
}

export function resolveLlmProvider(env: ParsedEnv = parseEnv()): "openai" | "anthropic" | null {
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
  env: ParsedEnv = parseEnv(),
): { model: string; temperature: number; maxTokens: number } {
  const fromFile = config.llm?.roles?.[role]
  const envKey = `COMP_${role.toUpperCase()}_MODEL` as keyof ParsedEnv
  const envModel = process.env[envKey as string]
  const base = fromFile ?? FALLBACK[role]
  return {
    model: envModel ?? base.model,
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
