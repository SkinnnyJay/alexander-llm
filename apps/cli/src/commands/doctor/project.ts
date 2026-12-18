import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { API_KEY_VARS, GIT_DIR, Providers } from "../../constants"
import { type Check, failed, passed, warned } from "./check"

const VAULT = "vault"
const LLM = "llm"
const DOTENV = "dotenv"
const VAULT_HINT = "Run: compendium doctor --fix  or  pnpm setup:vault"

export function checkVault(vaultPath: string): Check {
  const resolved = resolve(vaultPath)
  if (!existsSync(resolved)) {
    return failed(VAULT, `Vault directory missing: ${resolved}`, VAULT_HINT)
  }
  if (!existsSync(join(resolved, GIT_DIR))) {
    return failed(
      VAULT,
      `Vault at ${resolved} exists but has no .git, so it is not initialized`,
      VAULT_HINT,
    )
  }
  return passed(VAULT, `${resolved} (.git present)`)
}

export function checkEnv(root: string): Check {
  if (existsSync(join(root, ".env"))) return passed(DOTENV, ".env present")
  const hint = existsSync(join(root, ".env.example"))
    ? "Run: compendium doctor --fix  (copies .env.example → .env)"
    : "Create .env from .env.example"
  return warned(DOTENV, ".env not found (using process.env / defaults)", hint)
}

export function checkLlmConsistency(): Check {
  const hasOpenai = Boolean(process.env[API_KEY_VARS.openai]?.trim())
  const hasAnthropic = Boolean(process.env[API_KEY_VARS.anthropic]?.trim())
  const provider = process.env.COMP_LLM_PROVIDER

  if (!(hasOpenai || hasAnthropic)) {
    return warned(LLM, "No LLM API key: offline/deterministic mode only")
  }

  if (hasOpenai && hasAnthropic && !provider) {
    return warned(
      LLM,
      "Both OPENAI_API_KEY and ANTHROPIC_API_KEY set but COMP_LLM_PROVIDER not specified",
      "Set COMP_LLM_PROVIDER=openai or COMP_LLM_PROVIDER=anthropic in .env",
    )
  }

  if (provider && provider !== Providers.openai && provider !== Providers.anthropic) {
    return warned(
      LLM,
      `COMP_LLM_PROVIDER=${provider} is not recognized (expected openai or anthropic)`,
    )
  }

  const active = provider ?? (hasOpenai ? Providers.openai : Providers.anthropic)
  return passed(LLM, `Provider: ${active}`)
}
