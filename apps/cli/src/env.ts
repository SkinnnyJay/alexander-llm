import { config as loadDotenv } from "dotenv"
import { API_KEY_VARS, ENV_LOCAL_FILE } from "./constants"

const SHELL_ENV_KEYS = [
  "VAULT_PATH",
  "COMP_LLM_PROVIDER",
  API_KEY_VARS.openai,
  API_KEY_VARS.anthropic,
]

/** Loads `.env` then `.env.local`; variables already set in the shell win. */
export function loadEnvironment(): void {
  const shellEnv = new Map<string, string | undefined>()
  for (const key of SHELL_ENV_KEYS) {
    if (Object.hasOwn(process.env, key)) {
      shellEnv.set(key, process.env[key])
    }
  }
  loadDotenv({ quiet: true })
  loadDotenv({ path: ENV_LOCAL_FILE, override: true, quiet: true })
  for (const [key, v] of shellEnv) {
    if (v === undefined || v === "") delete process.env[key]
    else process.env[key] = v
  }
}
