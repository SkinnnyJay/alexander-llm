#!/usr/bin/env tsx
import { execSync } from "child_process"
import { existsSync, copyFileSync } from "fs"
import { dirname, resolve } from "path"
import { fileURLToPath } from "url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, "..")

function run(cmd: string, label: string) {
  console.log(`\n→ ${label}`)
  execSync(cmd, { cwd: ROOT, stdio: "inherit" })
}

async function main() {
  console.log("=== Compendium + LabWiki Setup ===\n")

  if (!existsSync(resolve(ROOT, ".env"))) {
    if (existsSync(resolve(ROOT, ".env.example"))) {
      copyFileSync(resolve(ROOT, ".env.example"), resolve(ROOT, ".env"))
      console.log("⚠ .env created from .env.example — fill in OPENAI_API_KEY before running")
    } else {
      console.warn("⚠ No .env or .env.example found")
    }
  }

  run("pnpm install", "Installing dependencies")
  run("pnpm setup:vault", "Initializing vault git repo")
  run("pnpm build", "Building TypeScript")

  console.log("\n✓ Setup complete.")
  console.log("  Run: VAULT_PATH=./labwiki/vault pnpm --filter @alexander-llm/cli exec tsx src/index.ts ingest <url>")
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
