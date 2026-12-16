import { config as loadDotenv } from "dotenv"

const SHELL_ENV_KEYS = [
  "VAULT_PATH",
  "COMP_LLM_PROVIDER",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
] as const

/** Loads `.env` then `.env.local`; variables already set in the shell win. */
export function loadEnvironment(): void {
  const shellEnv = new Map<string, string | undefined>()
  for (const key of SHELL_ENV_KEYS) {
    if (Object.hasOwn(process.env, key)) {
      shellEnv.set(key, process.env[key])
    }
  }
  loadDotenv({ quiet: true })
  loadDotenv({ path: ".env.local", override: true, quiet: true })
  for (const [key, v] of shellEnv) {
    if (v === undefined || v === "") delete process.env[key]
    else process.env[key] = v
  }
}
