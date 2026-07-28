/**
 * `compendium onboard` — interactive first-run setup wizard.
 *
 * Uses @inquirer/prompts for interactive mode; --defaults skips prompts.
 * Writes user choices to .env.local (never committed).
 * Finishes with a doctor check pass.
 */
import { existsSync, appendFileSync, readFileSync, writeFileSync } from "fs"
import { join, resolve } from "path"
import chalk from "chalk"
import { runDoctorChecks, runDoctorFix, printDoctorReport } from "./doctor.js"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface OnboardOptions {
  defaults: boolean
  root: string
}

interface OnboardAnswers {
  vaultPath: string
  provider: "openai" | "anthropic" | "none"
  apiKey: string
}

// ---------------------------------------------------------------------------
// .env.local helpers
// ---------------------------------------------------------------------------

function readEnvLocal(root: string): Record<string, string> {
  const p = join(root, ".env.local")
  if (!existsSync(p)) return {}
  const result: Record<string, string> = {}
  for (const line of readFileSync(p, "utf-8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m) result[m[1]!] = m[2]!
  }
  return result
}

function writeEnvLocalKey(root: string, key: string, value: string): void {
  const p = join(root, ".env.local")
  if (existsSync(p)) {
    const content = readFileSync(p, "utf-8")
    const re = new RegExp(`^${key}=.*$`, "m")
    if (re.test(content)) {
      writeFileSync(p, content.replace(re, `${key}=${value}`), "utf-8")
      return
    }
  }
  appendFileSync(p, `${key}=${value}\n`)
}

// ---------------------------------------------------------------------------
// Default values
// ---------------------------------------------------------------------------

const DEFAULTS: OnboardAnswers = {
  vaultPath: "./labwiki/vault",
  provider: "none",
  apiKey: "",
}

// ---------------------------------------------------------------------------
// Interactive prompts
// ---------------------------------------------------------------------------

async function promptAnswers(existing: Record<string, string>): Promise<OnboardAnswers> {
  // Dynamic import so the module only loads when needed
  const { input, select, password, confirm } = await import("@inquirer/prompts")

  console.log(chalk.bold("\nWelcome to Compendium onboard wizard!\n"))
  console.log(chalk.dim("This wizard configures your vault path and LLM provider."))
  console.log(chalk.dim("Settings are written to .env.local (never committed).\n"))

  const defaultVault = existing["VAULT_PATH"] ?? DEFAULTS.vaultPath
  const vaultPath = await input({
    message: "Vault path (local git repo for your knowledge base):",
    default: defaultVault,
  })

  const provider = await select<"openai" | "anthropic" | "none">({
    message: "LLM provider (for compile/answer — skip for offline mode):",
    choices: [
      { name: "None — offline/deterministic mode", value: "none" },
      { name: "OpenAI", value: "openai" },
      { name: "Anthropic", value: "anthropic" },
    ],
    default: (existing["COMP_LLM_PROVIDER"] ?? "none") as "openai" | "anthropic" | "none",
  })

  let apiKey = ""
  if (provider !== "none") {
    const envKey = provider === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY"
    const alreadySet = Boolean(existing[envKey])
    const writeKey = await confirm({
      message: alreadySet
        ? `${envKey} already set in .env.local — update it?`
        : `Enter your ${provider === "openai" ? "OpenAI" : "Anthropic"} API key now?`,
      default: !alreadySet,
    })
    if (writeKey) {
      apiKey = await password({
        message: `${envKey}:`,
        mask: "*",
      })
    }
  }

  return { vaultPath, provider, apiKey }
}

// ---------------------------------------------------------------------------
// Apply answers
// ---------------------------------------------------------------------------

async function applyAnswers(root: string, answers: OnboardAnswers): Promise<void> {
  const { vaultPath, provider, apiKey } = answers

  const resolvedVault = resolve(root, vaultPath)

  // Write .env.local entries
  writeEnvLocalKey(root, "VAULT_PATH", vaultPath)
  if (provider !== "none") {
    writeEnvLocalKey(root, "COMP_LLM_PROVIDER", provider)
    if (apiKey) {
      const envKey = provider === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY"
      writeEnvLocalKey(root, envKey, apiKey)
    }
  }

  console.log(chalk.dim("\n  Wrote settings to .env.local"))

  // Update process.env so doctor checks see new values
  process.env["VAULT_PATH"] = vaultPath
  if (provider !== "none") process.env["COMP_LLM_PROVIDER"] = provider
  if (apiKey) {
    const envKey = provider === "openai" ? "OPENAI_API_KEY" : "ANTHROPIC_API_KEY"
    process.env[envKey] = apiKey
  }

  // Initialize vault if needed
  const { existsSync: fsExistsSync } = await import("fs")
  const { join: pathJoin } = await import("path")
  if (!fsExistsSync(pathJoin(resolvedVault, ".git"))) {
    console.log(chalk.dim(`\n  Initializing vault at ${resolvedVault}…`))
    const { ensureVaultReady } = await import("@alexander-llm/vault")
    await ensureVaultReady(resolvedVault)
    console.log(chalk.green(`  ✓ Vault initialized`))
  }
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export async function runOnboard(opts: OnboardOptions): Promise<void> {
  const { root, defaults } = opts

  // Ensure .env exists so doctor doesn't false-flag it
  await runDoctorFix(root)

  const existing = readEnvLocal(root)

  let answers: OnboardAnswers
  if (defaults) {
    console.log(chalk.dim("  --defaults: using non-interactive defaults\n"))
    answers = {
      vaultPath: existing["VAULT_PATH"] ?? DEFAULTS.vaultPath,
      provider: (existing["COMP_LLM_PROVIDER"] as OnboardAnswers["provider"]) ?? DEFAULTS.provider,
      apiKey: DEFAULTS.apiKey,
    }
  } else {
    answers = await promptAnswers(existing)
  }

  await applyAnswers(root, answers)

  console.log(chalk.bold("\nRunning environment checks…"))
  const report = await runDoctorChecks(root)
  printDoctorReport(report)

  if (report.critical) {
    console.log(chalk.yellow("  Some checks need attention. Review the output above and re-run onboard or doctor --fix.\n"))
    process.exit(1)
  } else {
    console.log(chalk.green("  Onboard complete! Run: pnpm compendium ingest url <url>  to get started.\n"))
  }
}
