import { healVault } from "@alexander-llm/application"
import chalk from "chalk"
import type { Command } from "commander"
import { buildPorts } from "../di"
import { cliRequest, unwrap } from "../output"

async function heal(): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(await healVault(cliRequest({}), { vault: p.vault }))
  if (r.data.repairs.length === 0) {
    console.log(chalk.green("✓ Vault skeleton intact — nothing to repair."))
  } else {
    for (const rep of r.data.repairs) {
      console.log(chalk.green(`✓ ${rep.file}: ${rep.action}`))
    }
  }
  if (r.data.alreadyOk.length > 0) {
    console.log(chalk.dim(`  Already OK: ${r.data.alreadyOk.join(", ")}`))
  }
}

export function registerHealCommand(program: Command): void {
  program
    .command("heal")
    .description(
      "Repair vault skeleton: restore missing system files (index.md, journal.jsonl, etc.)",
    )
    .action(heal)
}
