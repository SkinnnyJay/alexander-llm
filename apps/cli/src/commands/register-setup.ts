import type { Command } from "commander"
import { printDoctorReport, runDoctorChecks, runDoctorFix } from "./doctor.js"
import { runOnboard } from "./onboard.js"

async function doctor(root: string, opts: { fix?: boolean; json?: boolean }): Promise<void> {
  if (opts.fix) {
    await runDoctorFix(root)
  }
  const report = await runDoctorChecks(root)
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    printDoctorReport(report)
  }
  if (report.critical) process.exit(1)
}

export function registerSetupCommands(program: Command, repoRoot: string): void {
  program
    .command("doctor")
    .description(
      "Check environment health (Node, pnpm, git, vault, .env, LLM keys, MarkItDown, Docker)",
    )
    .option("--fix", "Apply non-destructive auto-fixes (create .env, init vault)")
    .option("--json", "Output machine-readable JSON report")
    .action((opts: { fix?: boolean; json?: boolean }) => doctor(repoRoot, opts))

  program
    .command("onboard")
    .description("Interactive first-run setup: vault path, LLM provider, key write to .env.local")
    .option("--defaults", "Non-interactive mode — use defaults or existing .env.local values")
    .action(async (opts: { defaults?: boolean }) => {
      await runOnboard({ root: repoRoot, defaults: Boolean(opts.defaults) })
    })
}
