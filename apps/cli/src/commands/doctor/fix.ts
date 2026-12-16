import { copyFileSync, existsSync } from "node:fs"
import { join, resolve } from "node:path"
import { ensureVaultReady } from "@alexander-llm/vault"
import chalk from "chalk"
import { DEFAULT_VAULT_PATH, GIT_DIR } from "../../constants"

function fixEnvFile(root: string): void {
  const envPath = join(root, ".env")
  const examplePath = join(root, ".env.example")
  if (!existsSync(envPath) && existsSync(examplePath)) {
    copyFileSync(examplePath, envPath)
    console.log(chalk.green("  ✓ Created .env from .env.example"))
    console.log(chalk.dim("    Review and fill in secrets (API keys) before using LLM features."))
  } else if (existsSync(envPath)) {
    console.log(chalk.dim("  ○ .env already exists — skipped"))
  } else {
    console.log(chalk.yellow("  ✗ .env.example not found — create .env manually"))
  }
}

async function fixVault(): Promise<void> {
  const vaultPath = process.env.VAULT_PATH ?? DEFAULT_VAULT_PATH
  const resolved = resolve(vaultPath)
  const gitDir = join(resolved, GIT_DIR)

  if (!existsSync(gitDir)) {
    console.log(chalk.dim(`\n  Initializing vault at ${resolved}…`))
    await ensureVaultReady(resolved)
    console.log(chalk.green(`  ✓ Vault initialized at ${resolved}`))
    console.log(chalk.dim("    Run `pnpm setup:vault` to add initial folder structure and commit."))
  } else {
    console.log(chalk.dim("  ○ Vault already initialized — skipped"))
  }
}

export async function runDoctorFix(root: string): Promise<void> {
  console.log(chalk.bold("doctor --fix: applying non-destructive fixes…\n"))
  fixEnvFile(root)
  await fixVault()
  console.log("")
}
