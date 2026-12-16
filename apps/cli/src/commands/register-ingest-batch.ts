import { basename, join, resolve } from "node:path"
import { type IngestBatchHooks, ingestBatch } from "@alexander-llm/application"
import chalk from "chalk"
import type { Command } from "commander"
import { z } from "zod"
import { buildPorts } from "../di"
import { cliRequest, printZodError, unwrap } from "../output"

type FileCompletion = Parameters<NonNullable<IngestBatchHooks["onFileComplete"]>>[0]

function printMatched({
  directory,
  fileCount,
  extensions,
}: {
  directory: string
  fileCount: number
  extensions: string[]
}): void {
  console.log(chalk.dim(`  directory:  ${directory}`))
  console.log(chalk.dim(`  matched:    ${fileCount} file(s)`))
  console.log(chalk.dim(`  extensions: ${extensions.join(", ")}`))
  if (fileCount === 0) {
    console.log(chalk.yellow("  Nothing matched — add supported files under this path and retry."))
  }
}

function printCompletion({ outcome, sourceId, message }: FileCompletion): void {
  if (outcome === "processed") {
    const detail = chalk.dim(sourceId ? ` → ${sourceId}` : "")
    console.log(chalk.green(`             ✓ wrote raw`) + detail)
  } else if (outcome === "skipped") {
    const detail = chalk.dim(sourceId ? ` — ${sourceId}` : "")
    console.log(chalk.yellow(`             ○ duplicate (skipped)`) + detail)
  } else {
    console.log(chalk.red(`             ✗ ${message ?? "error"}`))
  }
}

function createIngestBatchCliHooks(title: string): IngestBatchHooks {
  return {
    onStart: (info) => {
      console.log("")
      console.log(chalk.bold(title))
      printMatched(info)
    },
    onFileStart: ({ file, index, total }) => {
      const name = basename(file)
      const pathLine = name === file ? "" : chalk.dim(`\n             ${file}`)
      console.log(`${chalk.cyan(`  [${index}/${total}]`)} ${name}${pathLine}`)
    },
    onFileComplete: printCompletion,
    onPersistManifest: () => {
      console.log(chalk.dim("  Saving inbox manifest (system/inbox-manifest.json)…"))
    },
  }
}

async function ingestDirectory(directory: string, title: string): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(
    await ingestBatch(
      cliRequest({ directory }),
      { vault: p.vault, intake: p.intake },
      createIngestBatchCliHooks(title),
    ),
  )
  const { processed, skipped, errors } = r.data
  console.log("")
  console.log(
    chalk.green(
      `✓ Done in ${r.durationMs}ms — ${processed} new, ${skipped} duplicates, ${errors.length} errors`,
    ),
  )
  for (const e of errors) console.error(chalk.red(`  ${e.file}: ${e.message}`))
  if (processed > 0) {
    console.log(
      chalk.dim(
        "  Next: pnpm compendium compile-batch  (or compile each sourceId with compendium compile <id>)",
      ),
    )
  }
}

const directorySchema = z.object({ dir: z.string().min(1) })

async function runBatch(label: string, dir: string, title: string): Promise<void> {
  const parsed = directorySchema.safeParse({ dir })
  if (!parsed.success) return printZodError(label, parsed.error)
  await ingestDirectory(parsed.data.dir, title)
}

export function registerBatchCommands(ingest: Command): void {
  ingest
    .command("inbox")
    .description(
      "Batch ingest from ./inbox (or --dir); canonical drop folder for PDFs / mixed files",
    )
    .option("-d, --dir <path>", "Directory to scan (default: <cwd>/inbox)")
    .action(async (opts: { dir?: string }) => {
      const directory = opts.dir ? resolve(process.cwd(), opts.dir) : join(process.cwd(), "inbox")
      await runBatch("ingest inbox", directory, "Ingest inbox")
    })

  ingest
    .command("batch <dir>")
    .description("Batch ingest supported files from a directory")
    .action(async (dir: string) => {
      await runBatch("ingest batch", dir, "Ingest batch")
    })
}
