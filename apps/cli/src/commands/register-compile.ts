import { compileInboxBatch, compilePage } from "@alexander-llm/application"
import { DEFAULT_BRANCH } from "@alexander-llm/contracts"
import { type PageKind, PageKindSchema } from "@alexander-llm/domain"
import chalk from "chalk"
import type { Command } from "commander"
import { API_KEY_VARS } from "../constants"
import { buildPorts } from "../di"
import { cliRequest, unwrap } from "../output"

const DEFAULT_PAGE_KIND = PageKindSchema.enum.concept

export function toPageKind(value: string): PageKind {
  const parsed = PageKindSchema.safeParse(value)
  return parsed.success ? parsed.data : DEFAULT_PAGE_KIND
}

async function compileOne(sourceId: string, pageKind: PageKind): Promise<void> {
  console.log(chalk.dim(`Compiling ${sourceId} (pageKind=${pageKind})…`))
  const p = await buildPorts()
  const r = unwrap(
    await compilePage(cliRequest({ sourceId, pageKind, branch: DEFAULT_BRANCH }), {
      vault: p.vault,
      processing: p.processing,
    }),
  )
  const { pageId, title, vaultPath, mode, indexUpdated } = r.data
  console.log(chalk.green(`✓ ${pageId} — ${title}`))
  console.log(
    chalk.dim(`  ${vaultPath} mode=${mode} indexUpdated=${indexUpdated} (${r.durationMs}ms)`),
  )
  if (mode === "passthrough") {
    console.warn(
      chalk.yellow(
        `  Compile used passthrough (no LLM): wiki page content matches raw source. Set ${API_KEY_VARS.openai} or ${API_KEY_VARS.anthropic} for LLM compile.`,
      ),
    )
  }
}

async function compileFromManifest(pageKind: PageKind, includeSkipped: boolean): Promise<void> {
  console.log(
    chalk.dim(
      `Compile batch from inbox manifest (pageKind=${pageKind}, includeSkipped=${includeSkipped})…`,
    ),
  )
  const p = await buildPorts()
  const r = unwrap(
    await compileInboxBatch(
      cliRequest({ pageKind, branch: DEFAULT_BRANCH, includeSkipped }),
      { vault: p.vault, processing: p.processing },
      {
        onSourceStart: ({ sourceId, index, total }) => {
          console.log(chalk.cyan(`  [${index}/${total}] ${sourceId}`))
        },
        onSourceComplete: ({ outcome, message, pageId }) => {
          if (outcome === "ok") console.log(chalk.green(`             ✓ ${pageId}`))
          else console.error(chalk.red(`             ✗ ${message ?? "failed"}`))
        },
      },
    ),
  )
  const { compiled, failed, total, errors } = r.data
  console.log("")
  console.log(
    chalk.green(
      `✓ compile-batch done in ${r.durationMs}ms — ${compiled} ok, ${failed} failed of ${total} source(s)`,
    ),
  )
  for (const e of errors) console.error(chalk.red(`  ${e.sourceId}: ${e.message}`))
}

export function registerCompileCommands(program: Command): void {
  program
    .command("compile <sourceId> [pageKind]")
    .description("Compile raw source into wiki page")
    .action(async (sourceId: string, pageKindArg: string = DEFAULT_PAGE_KIND) => {
      await compileOne(sourceId, toPageKind(pageKindArg))
    })

  program
    .command("compile-batch")
    .description(
      "Compile every sourceId from system/inbox-manifest.json into wiki/ (concept pages by default)",
    )
    .option(
      "--skip-skipped",
      "Only compile manifest rows with status done (exclude skipped/duplicate rows)",
      false,
    )
    .option(
      "-k, --page-kind <kind>",
      "Page kind: concept | entity | synthesis | notebook | run",
      DEFAULT_PAGE_KIND,
    )
    .action(async (opts: { skipSkipped?: boolean; pageKind?: string }) => {
      const pageKind = toPageKind(opts.pageKind ?? DEFAULT_PAGE_KIND)
      await compileFromManifest(pageKind, !opts.skipSkipped)
    })
}
