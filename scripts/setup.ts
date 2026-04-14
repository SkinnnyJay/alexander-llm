#!/usr/bin/env tsx
import { execFileSync } from "child_process"
import { existsSync, copyFileSync } from "fs"
import { dirname, resolve } from "path"
import { fileURLToPath } from "url"
import { ensureCliTools } from "./ensure-cli-tools"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, "..")

function runPnpm(args: string[], label: string) {
  console.log(`\n→ ${label}`)
  execFileSync("pnpm", args, { cwd: ROOT, stdio: "inherit" })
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

  runPnpm(["install"], "Installing dependencies")
  ensureCliTools(ROOT)
  runPnpm(["setup:vault"], "Initializing vault git repo")
  runPnpm(["build"], "Building TypeScript")

  console.log("\n✓ Setup complete.")
  console.log("  Try: pnpm compendium ingest url \"https://example.com\"")
  console.log("  Web: VAULT_PATH=$PWD/labwiki/vault pnpm dev   MCP: pnpm mcp")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
