import { ingestSource } from "@alexander-llm/application"
import { IngestProfileSchema, PrioritySchema } from "@alexander-llm/contracts"
import chalk from "chalk"
import type { Command } from "commander"
import { z } from "zod"
import { buildPorts } from "../di"
import { cliRequest, printZodError, unwrap } from "../output"

type Profile = z.infer<typeof IngestProfileSchema>
type Response = Awaited<ReturnType<typeof ingestSource>>
type Ingested = Extract<Response, { ok: true }>["data"]

const uriSchema = z.object({
  uri: z.string().min(1),
  profile: IngestProfileSchema.optional(),
})

interface SourceCommand {
  name: string
  argument: string
  description: string
  profile: Profile
  report: (data: Ingested) => void
}

function reportId(data: Ingested): void {
  console.log(chalk.green(`✓ ${data.sourceId}`))
}

function reportWithNextStep(data: Ingested): void {
  console.log(chalk.green(`✓ Ingested: ${data.sourceId}`))
  if (data.isDuplicate) console.log(chalk.dim("  (duplicate — skipped write)"))
  else console.log(chalk.dim(`  Next: compendium compile ${data.sourceId}`))
}

const { auto, youtube, pdf, file, crawl, article } = IngestProfileSchema.enum

const URL_ARGUMENT = "<url>"

const SOURCE_COMMANDS: SourceCommand[] = [
  {
    name: "url",
    argument: "<uri>",
    description: "Ingest any URL (auto-detect YouTube, PDF, gist raw)",
    profile: auto,
    report: reportWithNextStep,
  },
  {
    name: "youtube",
    argument: URL_ARGUMENT,
    description: "Force YouTube transcript ingest",
    profile: youtube,
    report: reportId,
  },
  {
    name: "pdf",
    argument: "<pathOrUrl>",
    description: "Ingest PDF from file path or https URL",
    profile: pdf,
    report: reportId,
  },
  {
    name: "file",
    argument: "<path>",
    description: "Ingest local file (md, html, pdf, epub via pandoc, …)",
    profile: file,
    report: reportId,
  },
  {
    name: "crawl",
    argument: URL_ARGUMENT,
    description: "Ingest a web page without gist or PDF detection (alias of article)",
    profile: crawl,
    report: reportId,
  },
  {
    name: "article",
    argument: URL_ARGUMENT,
    description: "Ingest a web page without gist or PDF detection (same as crawl)",
    profile: article,
    report: reportId,
  },
]

function emitIngestJson(r: Response): void {
  if (!r.ok) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: r.error.message })}\n`)
    process.exit(1)
  }
  process.stdout.write(
    `${JSON.stringify({ ok: true, sourceId: r.data.sourceId, isDuplicate: r.data.isDuplicate })}\n`,
  )
}

async function ingestOne(command: SourceCommand, uri: string, json: boolean): Promise<void> {
  const parsed = uriSchema.safeParse({ uri, profile: command.profile })
  if (!parsed.success) return printZodError(`ingest ${command.name}`, parsed.error)
  const p = await buildPorts()
  const response = await ingestSource(
    cliRequest({
      uri: parsed.data.uri,
      priority: PrioritySchema.enum.normal,
      ingestProfile: command.profile,
      cwd: process.cwd(),
    }),
    { vault: p.vault, intake: p.intake },
  )
  if (json) return emitIngestJson(response)
  command.report(unwrap(response).data)
}

export function registerSourceCommands(ingest: Command): void {
  for (const command of SOURCE_COMMANDS) {
    ingest
      .command(`${command.name} ${command.argument}`)
      .description(command.description)
      .option("--json", "Machine-readable JSON output")
      .action(async (uri: string, opts: { json?: boolean }) => {
        await ingestOne(command, uri, Boolean(opts.json))
      })
  }
}
