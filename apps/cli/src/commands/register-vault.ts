import chalk from "chalk"
import type { Command } from "commander"
import { buildPorts } from "../di"
import { cliRequest, unwrap } from "../output"

async function diffRefs(from: string, to: string): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(await p.vault.diff(cliRequest({ from, to })))
  console.log(chalk.dim(JSON.stringify(r.data.summary, null, 2)))
  for (const f of r.data.files) {
    console.log(chalk.cyan(`${f.status} ${f.vaultPath} +${f.additions}/-${f.deletions}`))
  }
}

export function registerVaultCommands(program: Command): void {
  program
    .command("vault")
    .description("Git-backed vault helpers")
    .command("diff <from> <to>")
    .description("Diff two refs (commit-ish)")
    .action(diffRefs)
}
