import chalk from "chalk"
import type { DoctorReport } from "../doctor.js"
import { type CheckStatus, Status } from "./check"

const NAME_COLUMN_WIDTH = 14

function printSummary(report: DoctorReport): void {
  if (report.critical) {
    console.log(chalk.red("  One or more critical checks failed. Run: compendium doctor --fix\n"))
    return
  }
  const warns = report.checks.filter((c) => c.status === Status.warn).length
  if (warns === 0) {
    console.log(chalk.green("  All checks passed.\n"))
    return
  }
  console.log(
    chalk.yellow(
      `  ${warns} warning(s). Run: compendium doctor --fix  to resolve auto-fixable issues.\n`,
    ),
  )
}

export function printDoctorReport(report: DoctorReport): void {
  const icon: Record<CheckStatus, string> = {
    ok: chalk.green("✓"),
    warn: chalk.yellow("⚠"),
    fail: chalk.red("✗"),
  }

  console.log(chalk.bold(`\ncompendium doctor  (${report.platform})\n`))
  for (const c of report.checks) {
    const prefix = icon[c.status]
    console.log(`  ${prefix}  ${chalk.bold(c.name.padEnd(NAME_COLUMN_WIDTH))} ${c.message}`)
    if (c.fixHint && c.status !== Status.ok) {
      console.log(chalk.dim(`              → ${c.fixHint}`))
    }
  }
  console.log("")

  printSummary(report)
}
