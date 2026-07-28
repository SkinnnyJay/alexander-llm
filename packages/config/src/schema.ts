import { z } from "zod"

const LlmRoleOptionsSchema = z.object({
  model: z.string(),
  temperature: z.number().min(0).max(2).default(0.2),
  maxTokens: z.number().positive().default(8192),
})

export const CompendiumConfigSchema = z.object({
  llm: z
    .object({
      defaultProvider: z.enum(["openai", "anthropic"]).optional(),
      roles: z
        .object({
          compiler: LlmRoleOptionsSchema.optional(),
          answer: LlmRoleOptionsSchema.optional(),
          judge: LlmRoleOptionsSchema.optional(),
          archivist: LlmRoleOptionsSchema.optional(),
          verify: LlmRoleOptionsSchema.optional(),
        })
        .optional(),
    })
    .optional(),
  prompts: z
    .object({
      compiler: z.string().optional(),
      answer: z.string().optional(),
      judge: z.string().optional(),
      archivist: z.string().optional(),
      curate: z.string().optional(),
      verify: z.string().optional(),
    })
    .optional(),
  intake: z
    .object({
      enableCrawl: z.boolean().optional(),
    })
    .optional(),
})

export type CompendiumConfig = z.infer<typeof CompendiumConfigSchema>

export const EnvSchema = z.object({
  VAULT_PATH: z.string().min(1).optional(),
  COMPENDIUM_CONFIG_PATH: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  COMP_LLM_PROVIDER: z.enum(["openai", "anthropic"]).optional(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).optional(),
})

export type ParsedEnv = z.infer<typeof EnvSchema>

/** Typed env access (simpill-style API; local impl — @simpill/env.utils has broken npm deps). */
export function getEnvValue<K extends keyof ParsedEnv>(key: K, required: true): NonNullable<ParsedEnv[K]>
export function getEnvValue<K extends keyof ParsedEnv>(key: K, required: false): ParsedEnv[K]
export function getEnvValue<K extends keyof ParsedEnv>(key: K, required: boolean): ParsedEnv[K] | NonNullable<ParsedEnv[K]> {
  const raw = process.env[key as string]
  if (required && (raw === undefined || raw === "")) {
    throw new Error(`Missing required environment variable: ${String(key)}`)
  }
  return raw as ParsedEnv[K]
}

export function parseEnv(env: NodeJS.ProcessEnv = process.env): ParsedEnv {
  const parsed = EnvSchema.safeParse(env)
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")
    throw new Error(`Invalid environment: ${details}`)
  }
  return parsed.data
}
