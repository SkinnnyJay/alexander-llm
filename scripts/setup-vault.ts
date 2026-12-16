#!/usr/bin/env tsx
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { config } from "dotenv"
import { simpleGit } from "simple-git"
import { ensureVaultReady } from "../packages/vault/src/ensure-vault.ts"

config({ quiet: true })

const VAULT_PATH = resolve(process.env.VAULT_PATH ?? "./labwiki/vault")
const VAULT_AUTHOR_NAME = process.env.VAULT_AUTHOR_NAME ?? "Compendium Agent"
const VAULT_AUTHOR_EMAIL = process.env.VAULT_AUTHOR_EMAIL ?? "agent@compendium.local"

const FOLDERS = [
  "raw",
  "wiki/concepts",
  "wiki/entities",
  "wiki/syntheses",
  "wiki/notebooks",
  "wiki/runs",
  "system",
]

const SYSTEM_FILES: Record<string, string> = {
  "system/index.md": "# Index\n\n_No pages yet._\n",
  "system/log.md": "# Log\n\n_No entries yet._\n",
  "system/journal.jsonl": "",
  "system/sources.json": "{}",
  "system/AGENTS.md": "# Agents\n\nAgent instructions go here.\n",
  "system/SCHEMA.md": `# Schema

Dual-citizen vault conventions (markdown + git is truth).

## Paths
- \`raw/<sourceId>.md\` — ingested sources
- \`wiki/<kind>/<pageId>.md\` — compiled pages (LLM or passthrough)
- \`system/\` — index, journal, sources, this file

## Page frontmatter (wiki)
- \`status\`: draft | compiled | verified | stale
- \`compileMode\`: llm | passthrough (optional on older pages; set by current compilers)
- \`claimIds\`: always [] until claim extraction ships
- \`sourceIds\`: provenance to raw sources
`,
  ".gitignore": "*.lock\n.DS_Store\ntmp/\n",
}

async function main() {
  console.log(`Setting up vault at: ${VAULT_PATH}`)

  await ensureVaultReady(VAULT_PATH)
  const git = simpleGit(VAULT_PATH)

  for (const folder of FOLDERS) {
    const fullPath = join(VAULT_PATH, folder)
    if (!existsSync(fullPath)) {
      mkdirSync(fullPath, { recursive: true })
      console.log(`  Created: ${folder}/`)
    }
  }

  for (const [relPath, content] of Object.entries(SYSTEM_FILES)) {
    const fullPath = join(VAULT_PATH, relPath)
    if (!existsSync(fullPath)) {
      writeFileSync(fullPath, content, "utf-8")
      console.log(`  Created: ${relPath}`)
    }
  }

  const log = await git.log().catch(() => ({ total: 0 }))
  if (log.total === 0) {
    await git.add(["."])
    await git.commit("system.init: vault skeleton")
    console.log("  Initial commit created.")
  }

  const head = await git.revparse(["HEAD"])
  console.log(`\n✓ Vault ready at ${VAULT_PATH} (HEAD: ${head.slice(0, 8)})`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
