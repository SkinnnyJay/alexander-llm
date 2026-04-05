#!/usr/bin/env tsx
import { existsSync, mkdirSync, writeFileSync } from "fs"
import { join, resolve } from "path"
import { simpleGit } from "simple-git"
import { config } from "dotenv"

config()

const VAULT_PATH = resolve(process.env["VAULT_PATH"] ?? "./labwiki/vault")
const VAULT_AUTHOR_NAME = process.env["VAULT_AUTHOR_NAME"] ?? "Compendium Agent"
const VAULT_AUTHOR_EMAIL = process.env["VAULT_AUTHOR_EMAIL"] ?? "agent@compendium.local"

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
  "system/SCHEMA.md": "# Schema\n\nSchema reference goes here.\n",
  ".gitignore": "*.lock\n.DS_Store\ntmp/\n",
}

async function main() {
  console.log(`Setting up vault at: ${VAULT_PATH}`)

  mkdirSync(VAULT_PATH, { recursive: true })

  const git = simpleGit(VAULT_PATH)
  const isRepo = await git.checkIsRepo().catch(() => false)

  if (!isRepo) {
    console.log("  git init...")
    await git.init()
    await git.addConfig("user.name", VAULT_AUTHOR_NAME)
    await git.addConfig("user.email", VAULT_AUTHOR_EMAIL)
  } else {
    console.log("  Already a git repo, skipping init.")
  }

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

main().catch(err => {
  console.error(err)
  process.exit(1)
})
