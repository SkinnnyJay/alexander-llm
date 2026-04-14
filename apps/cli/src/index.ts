import { config as loadDotenv } from "dotenv"
import { randomUUID } from "crypto"
import { basename, join, resolve } from "path"
import { Command } from "commander"
import chalk from "chalk"
import { z } from "zod"
import { createLogger } from "@alexander-llm/logging"
import { PageKindSchema } from "@alexander-llm/domain"
import {
  ingestSource,
  ingestBatch,
  compilePage,
  compileInboxBatch,
  answerQuestion,
  searchKnowledge,
  runResearch,
  type IngestBatchHooks,
} from "@alexander-llm/application"
import { IngestProfileSchema, SearchKnowledgePayloadSchema } from "@alexander-llm/contracts"
import { parseEnv, resolveLlmProvider } from "@alexander-llm/config"
import { buildPorts } from "./di"

const _vaultFromShell = process.env["VAULT_PATH"]
const _llmProviderFromShell = process.env["COMP_LLM_PROVIDER"]
loadDotenv()
loadDotenv({ path: ".env.local", override: true })
if (_vaultFromShell) process.env["VAULT_PATH"] = _vaultFromShell
if (_llmProviderFromShell) process.env["COMP_LLM_PROVIDER"] = _llmProviderFromShell

const logger = createLogger("cli")

function printZodError(cmd: string, err: z.ZodError): void {
  console.error(chalk.red(`${cmd}: validation failed`))
  console.error(chalk.dim(JSON.stringify(err.flatten(), null, 2)))
}

const program = new Command().name("compendium").description("Compendium / LabWiki CLI").version("0.0.1")

program.hook("preAction", async () => {
  try {
    const env = parseEnv()
    const p = resolveLlmProvider(env)
    if (p) logger.info({ llmProvider: p }, "LLM provider active")
    else logger.info("No LLM API keys — deterministic / offline mode for compile/answer")
  } catch (e) {
    logger.warn({ err: String(e) }, "LLM provider resolution warning")
  }
})

async function withPorts<T>(fn: (p: Awaited<ReturnType<typeof buildPorts>>) => Promise<T>): Promise<T> {
  const p = await buildPorts()
  return fn(p)
}

function createIngestBatchCliHooks(title: string): IngestBatchHooks {
  return {
    onStart: ({ directory, fileCount, extensions }) => {
      console.log("")
      console.log(chalk.bold(title))
      console.log(chalk.dim(`  directory:  ${directory}`))
      console.log(chalk.dim(`  matched:    ${fileCount} file(s)`))
      console.log(chalk.dim(`  extensions: ${extensions.join(", ")}`))
      if (fileCount === 0) {
        console.log(chalk.yellow("  Nothing matched — add supported files under this path and retry."))
      }
    },
    onFileStart: ({ file, index, total }) => {
      const name = basename(file)
      const pathLine = name === file ? "" : chalk.dim(`\n             ${file}`)
      console.log(chalk.cyan(`  [${index}/${total}]`) + ` ${name}` + pathLine)
    },
    onFileComplete: ({ outcome, sourceId, message }) => {
      if (outcome === "processed") {
        console.log(chalk.green(`             ✓ wrote raw`) + chalk.dim(sourceId ? ` → ${sourceId}` : ""))
      } else if (outcome === "skipped") {
        console.log(chalk.yellow(`             ○ duplicate (skipped)`) + chalk.dim(sourceId ? ` — ${sourceId}` : ""))
      } else {
        console.log(chalk.red(`             ✗ ${message ?? "error"}`))
      }
    },
    onPersistManifest: () => {
      console.log(chalk.dim("  Saving inbox manifest (system/inbox-manifest.json)…"))
    },
  }
}

const ingest = program.command("ingest").description("Normalize sources into raw markdown")

const uriSchema = z.object({
  uri: z.string().min(1),
  profile: IngestProfileSchema.optional(),
})

ingest
  .command("url <uri>")
  .description("Ingest any URL (auto-detect YouTube, PDF, gist raw)")
  .action(async (uri: string) => {
    const parsed = uriSchema.safeParse({ uri, profile: "auto" as const })
    if (!parsed.success) return printZodError("ingest url", parsed.error)
    const r = await withPorts(async (p) =>
      ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { uri: parsed.data.uri, priority: "normal", ingestProfile: "auto", cwd: process.cwd() },
        },
        { vault: p.vault, intake: p.intake },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ Ingested: ${r.data.sourceId}`))
    if (r.data.isDuplicate) console.log(chalk.dim("  (duplicate — skipped write)"))
    else console.log(chalk.dim(`  Next: compendium compile ${r.data.sourceId}`))
  })

ingest
  .command("youtube <url>")
  .description("Force YouTube transcript ingest")
  .action(async (url: string) => {
    const parsed = uriSchema.safeParse({ uri: url, profile: "youtube" })
    if (!parsed.success) return printZodError("ingest youtube", parsed.error)
    const r = await withPorts(async (p) =>
      ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "youtube",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("pdf <pathOrUrl>")
  .description("Ingest PDF from file path or https URL")
  .action(async (pathOrUrl: string) => {
    const parsed = uriSchema.safeParse({ uri: pathOrUrl, profile: "pdf" })
    if (!parsed.success) return printZodError("ingest pdf", parsed.error)
    const r = await withPorts(async (p) =>
      ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "pdf",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("file <path>")
  .description("Ingest local file (md, html, pdf, epub via pandoc, …)")
  .action(async (path: string) => {
    const parsed = uriSchema.safeParse({ uri: path, profile: "file" })
    if (!parsed.success) return printZodError("ingest file", parsed.error)
    const r = await withPorts(async (p) =>
      ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "file",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("crawl <url>")
  .description("Ingest URL with crawl-style HTML cleanup (alias of article path)")
  .action(async (url: string) => {
    const parsed = uriSchema.safeParse({ uri: url, profile: "crawl" })
    if (!parsed.success) return printZodError("ingest crawl", parsed.error)
    const r = await withPorts(async (p) =>
      ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "crawl",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("article <url>")
  .description("Ingest article URL with heavier HTML cleanup (same as crawl)")
  .action(async (url: string) => {
    const parsed = uriSchema.safeParse({ uri: url, profile: "article" })
    if (!parsed.success) return printZodError("ingest article", parsed.error)
    const r = await withPorts(async (p) =>
      ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "article",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("inbox")
  .description("Batch ingest from ./inbox (or --dir); canonical drop folder for PDFs / mixed files")
  .option("-d, --dir <path>", "Directory to scan (default: <cwd>/inbox)")
  .action(async (opts: { dir?: string }) => {
    const directory = opts.dir ? resolve(process.cwd(), opts.dir) : join(process.cwd(), "inbox")
    const parsed = z.object({ dir: z.string().min(1) }).safeParse({ dir: directory })
    if (!parsed.success) return printZodError("ingest inbox", parsed.error)
    const r = await withPorts(async (p) =>
      ingestBatch(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { directory: parsed.data.dir },
        },
        { vault: p.vault, intake: p.intake },
        createIngestBatchCliHooks("Ingest inbox"),
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log("")
    console.log(
      chalk.green(
        `✓ Done in ${r.durationMs}ms — ${r.data.processed} new, ${r.data.skipped} duplicates, ${r.data.errors.length} errors`,
      ),
    )
    for (const e of r.data.errors) console.error(chalk.red(`  ${e.file}: ${e.message}`))
    if (r.data.processed > 0) {
      console.log(
        chalk.dim("  Next: pnpm compendium compile-batch  (or compile each sourceId with compendium compile <id>)"),
      )
    }
  })

ingest
  .command("batch <dir>")
  .description("Batch ingest supported files from a directory")
  .action(async (dir: string) => {
    const parsed = z.object({ dir: z.string().min(1) }).safeParse({ dir })
    if (!parsed.success) return printZodError("ingest batch", parsed.error)
    const r = await withPorts(async (p) =>
      ingestBatch(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { directory: parsed.data.dir },
        },
        { vault: p.vault, intake: p.intake },
        createIngestBatchCliHooks("Ingest batch"),
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log("")
    console.log(
      chalk.green(
        `✓ Done in ${r.durationMs}ms — ${r.data.processed} new, ${r.data.skipped} duplicates, ${r.data.errors.length} errors`,
      ),
    )
    for (const e of r.data.errors) console.error(chalk.red(`  ${e.file}: ${e.message}`))
    if (r.data.processed > 0) {
      console.log(
        chalk.dim("  Next: pnpm compendium compile-batch  (or compile each sourceId with compendium compile <id>)"),
      )
    }
  })

program
  .command("compile <sourceId> [pageKind]")
  .description("Compile raw source into wiki page")
  .action(async (sourceId: string, pageKindArg = "concept") => {
    const pk = PageKindSchema.safeParse(pageKindArg)
    const pageKind = pk.success ? pk.data : "concept"
    console.log(chalk.dim(`Compiling ${sourceId} (pageKind=${pageKind})…`))
    const r = await withPorts(async (p) =>
      compilePage(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { sourceId, pageKind, branch: "main", force: false },
        },
        { vault: p.vault, processing: p.processing },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.pageId}`))
    console.log(
      chalk.dim(`  ${r.data.vaultPath} indexUpdated=${r.data.indexUpdated} (${r.durationMs}ms)`),
    )
  })

program
  .command("compile-batch")
  .description("Compile every sourceId from system/inbox-manifest.json into wiki/ (concept pages by default)")
  .option(
    "--skip-skipped",
    "Only compile manifest rows with status done (exclude skipped/duplicate rows)",
    false,
  )
  .option("-k, --page-kind <kind>", "Page kind: concept | entity | synthesis | notebook | run", "concept")
  .action(async (opts: { skipSkipped?: boolean; pageKind?: string }) => {
    const pk = PageKindSchema.safeParse(opts.pageKind ?? "concept")
    const pageKind = pk.success ? pk.data : "concept"
    const includeSkipped = !opts.skipSkipped
    console.log(chalk.dim(`Compile batch from inbox manifest (pageKind=${pageKind}, includeSkipped=${includeSkipped})…`))
    const r = await withPorts(async (p) =>
      compileInboxBatch(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { pageKind, branch: "main", includeSkipped },
        },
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
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log("")
    console.log(
      chalk.green(
        `✓ compile-batch done in ${r.durationMs}ms — ${r.data.compiled} ok, ${r.data.failed} failed of ${r.data.total} source(s)`,
      ),
    )
    if (r.data.errors.length > 0) {
      for (const e of r.data.errors) console.error(chalk.red(`  ${e.sourceId}: ${e.message}`))
    }
  })

program
  .command("search <query>")
  .description("Search vault markdown (index → frontmatter → body; wiki then raw)")
  .action(async (query: string) => {
    const parsed = SearchKnowledgePayloadSchema.safeParse({ query })
    if (!parsed.success) return printZodError("search", parsed.error)
    const r = await withPorts(async (p) =>
      searchKnowledge(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: parsed.data,
        },
        { vaultPath: p.vaultPath },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    for (const h of r.data.hits) {
      console.log(chalk.cyan(`${h.title}`) + chalk.dim(`  ${h.vaultPath}`))
      console.log(chalk.dim(`  ${h.snippet}`))
    }
    if (r.data.hits.length === 0) console.log(chalk.dim("No hits."))
  })

program
  .command("answer")
  .description("Answer a question using vault retrieval (+ LLM when configured)")
  .requiredOption("-q, --question <text>", "Question text")
  .option("--synthesis", "Write wiki/syntheses page with the answer")
  .action(async (opts: { question: string; synthesis?: boolean }) => {
    const r = await withPorts(async (p) =>
      answerQuestion(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { question: opts.question, writeSynthesis: Boolean(opts.synthesis) },
        },
        { vaultPath: p.vaultPath, vault: p.vault, config: p.config, repoRoot: p.repoRoot },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(r.data.answer)
    if (r.data.synthesisPath) console.log(chalk.dim(`\nSynthesis: ${r.data.synthesisPath}`))
  })

program
  .command("research")
  .description("LabWiki: run research.yaml via Docker and write wiki run page on a branch")
  .requiredOption("-c, --config <path>", "Path to research.yaml")
  .requiredOption("-w, --workspace <path>", "Host directory mounted at /work in container")
  .option("-i, --image <name>", "Docker image", "node:22-bookworm")
  .action(async (opts: { config: string; workspace: string; image?: string }) => {
    const r = await withPorts(async (p) =>
      runResearch(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {
            researchYamlPath: opts.config,
            hostWorkspace: opts.workspace,
            dockerImage: opts.image ?? "node:22-bookworm",
          },
        },
        { vault: p.vault, config: p.config, repoRoot: p.repoRoot },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ Run ${r.data.runId} on ${r.data.branch}`))
    console.log(chalk.dim(JSON.stringify(r.data, null, 2)))
  })

const vaultCmd = program.command("vault").description("Git-backed vault helpers")

vaultCmd
  .command("diff <from> <to>")
  .description("Diff two refs (commit-ish)")
  .action(async (from: string, to: string) => {
    const r = await withPorts(async (p) =>
      p.vault.diff({
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: "cli",
        payload: { from, to },
      }),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.dim(JSON.stringify(r.data.summary, null, 2)))
    for (const f of r.data.files) {
      console.log(chalk.cyan(`${f.status} ${f.vaultPath} +${f.additions}/-${f.deletions}`))
    }
  })

program.parse()
