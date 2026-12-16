import chalk from "chalk"
import { API_KEY_VARS, type ProviderChoice, Providers } from "../../constants"

export interface OnboardAnswers {
  vaultPath: string
  provider: ProviderChoice
  apiKey: string
}

type Existing = Record<string, string>

async function promptApiKey(
  provider: Exclude<ProviderChoice, typeof Providers.none>,
  existing: Existing,
): Promise<string> {
  const { password, confirm } = await import("@inquirer/prompts")
  const envKey = API_KEY_VARS[provider]
  const alreadySet = Boolean(existing[envKey])
  const writeKey = await confirm({
    message: alreadySet
      ? `${envKey} already set in .env.local — update it?`
      : `Enter your ${provider === Providers.openai ? "OpenAI" : "Anthropic"} API key now?`,
    default: !alreadySet,
  })
  if (!writeKey) return ""
  return password({ message: `${envKey}:`, mask: "*" })
}

export async function promptAnswers(
  existing: Existing,
  defaultVaultPath: string,
): Promise<OnboardAnswers> {
  const { input, select } = await import("@inquirer/prompts")

  console.log(chalk.bold("\nWelcome to Compendium onboard wizard!\n"))
  console.log(chalk.dim("This wizard configures your vault path and LLM provider."))
  console.log(chalk.dim("Settings are written to .env.local (never committed).\n"))

  const vaultPath = await input({
    message: "Vault path (local git repo for your knowledge base):",
    default: existing.VAULT_PATH ?? defaultVaultPath,
  })

  const provider = await select<ProviderChoice>({
    message: "LLM provider (for compile/answer — skip for offline mode):",
    choices: [
      { name: "None — offline/deterministic mode", value: Providers.none },
      { name: "OpenAI", value: Providers.openai },
      { name: "Anthropic", value: Providers.anthropic },
    ],
    default: (existing.COMP_LLM_PROVIDER ?? Providers.none) as ProviderChoice,
  })

  const apiKey = provider === Providers.none ? "" : await promptApiKey(provider, existing)

  return { vaultPath, provider, apiKey }
}
