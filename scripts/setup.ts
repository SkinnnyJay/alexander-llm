#!/usr/bin/env tsx
import { execFileSync } from "node:child_process"
import { copyFileSync, existsSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { ensureCliTools } from "./ensure-cli-tools"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, "..")
const ENV_FILE = ".env.local"
const ENV_EXAMPLE = ".env.example"

function runPnpm(args: string[], label: string) {
  console.log(`\n→ ${label}`)
  execFileSync("pnpm", args, { cwd: ROOT, stdio: "inherit" })
}

async function main() {
  console.log("=== Compendium + LabWiki Setup ===\n")

  if (!existsSync(resolve(ROOT, ENV_FILE))) {
    if (existsSync(resolve(ROOT, ENV_EXAMPLE))) {
      copyFileSync(resolve(ROOT, ENV_EXAMPLE), resolve(ROOT, ENV_FILE))
      console.log(
        "✓ .env.local created from .env.example. API keys are optional; add one to enable LLM features.",
      )
    } else {
      console.warn("⚠ No .env.local or .env.example found")
    }
  }

  runPnpm(["install"], "Installing dependencies")
  ensureCliTools(ROOT)
  runPnpm(["setup:vault"], "Initializing vault git repo")
  runPnpm(["typecheck"], "Type-checking")

  console.log("\n✓ Setup complete.")
  console.log('  Try: pnpm compendium ingest url "https://example.com"')
  console.log("  Web: pnpm dev   MCP: see docs/mcp.md")
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
