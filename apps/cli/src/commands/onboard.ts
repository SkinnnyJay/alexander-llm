import { existsSync } from "node:fs"
import { join, resolve } from "node:path"
import chalk from "chalk"
import { API_KEY_VARS, DEFAULT_VAULT_PATH, GIT_DIR, Providers } from "../constants"
import { printDoctorReport, runDoctorChecks, runDoctorFix } from "./doctor.js"
import { readEnvLocal, writeEnvLocalKey } from "./onboard/env-local"
import { type OnboardAnswers, promptAnswers } from "./onboard/prompts"

export interface OnboardOptions {
  defaults: boolean
  root: string
}

function saveSettings(root: string, { vaultPath, provider, apiKey }: OnboardAnswers): void {
  const keyVar = provider === Providers.openai ? API_KEY_VARS.openai : API_KEY_VARS.anthropic

  writeEnvLocalKey(root, "VAULT_PATH", vaultPath)
  if (provider !== Providers.none) {
    writeEnvLocalKey(root, "COMP_LLM_PROVIDER", provider)
    if (apiKey) writeEnvLocalKey(root, keyVar, apiKey)
  }

  console.log(chalk.dim("\n  Wrote settings to .env.local"))

  // Update process.env so doctor checks see new values
  process.env.VAULT_PATH = vaultPath
  if (provider !== Providers.none) process.env.COMP_LLM_PROVIDER = provider
  if (apiKey) process.env[keyVar] = apiKey
}

async function applyAnswers(root: string, answers: OnboardAnswers): Promise<void> {
  const resolvedVault = resolve(root, answers.vaultPath)
  saveSettings(root, answers)

  if (!existsSync(join(resolvedVault, GIT_DIR))) {
    console.log(chalk.dim(`\n  Initializing vault at ${resolvedVault}…`))
    const { ensureVaultReady } = await import("@alexander-llm/vault")
    await ensureVaultReady(resolvedVault)
    console.log(chalk.green(`  ✓ Vault initialized`))
  }
}

function defaultAnswers(existing: Record<string, string>): OnboardAnswers {
  console.log(chalk.dim("  --defaults: using non-interactive defaults\n"))
  return {
    vaultPath: existing.VAULT_PATH ?? DEFAULT_VAULT_PATH,
    provider: (existing.COMP_LLM_PROVIDER as OnboardAnswers["provider"]) ?? Providers.none,
    apiKey: "",
  }
}

export async function runOnboard(opts: OnboardOptions): Promise<void> {
  const { root, defaults } = opts

  // Ensure .env exists so doctor doesn't false-flag it
  await runDoctorFix(root)

  const existing = readEnvLocal(root)
  const answers = defaults
    ? defaultAnswers(existing)
    : await promptAnswers(existing, DEFAULT_VAULT_PATH)

  await applyAnswers(root, answers)

  console.log(chalk.bold("\nRunning environment checks…"))
  const report = await runDoctorChecks(root)
  printDoctorReport(report)

  if (report.critical) {
    console.log(
      chalk.yellow(
        "  Some checks need attention. Review the output above and re-run onboard or doctor --fix.\n",
      ),
    )
    process.exit(1)
  } else {
    console.log(
      chalk.green("  Onboard complete! Run: pnpm compendium ingest url <url>  to get started.\n"),
    )
  }
}
