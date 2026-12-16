import { randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  answerQuestion,
  compileInboxBatch,
  compilePage,
  debateQuestion,
  healVault,
  type IngestBatchHooks,
  ingestBatch,
  ingestSource,
  listWatchlists,
  runResearch,
  runWatchlist,
  searchKnowledge,
  upsertWatchlist,
  verifyAnswer,
} from "@alexander-llm/application"
import { parseEnv, resolveLlmProvider } from "@alexander-llm/config"
import { IngestProfileSchema, SearchKnowledgePayloadSchema } from "@alexander-llm/contracts"
import { PageKindSchema } from "@alexander-llm/domain"
import { createLogger } from "@alexander-llm/logging"
import chalk from "chalk"
import { Command } from "commander"
import { config as loadDotenv } from "dotenv"
import { z } from "zod"
import { printDoctorReport, runDoctorChecks, runDoctorFix } from "./commands/doctor.js"
import { runOnboard } from "./commands/onboard.js"
import { buildPorts } from "./di"

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const REPO_ROOT = resolve(__dirname, "../../..")

const SHELL_ENV_KEYS = [
  "VAULT_PATH",
  "COMP_LLM_PROVIDER",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
] as const
const shellEnv = new Map<string, string | undefined>()
for (const key of SHELL_ENV_KEYS) {
  if (Object.hasOwn(process.env, key)) {
    shellEnv.set(key, process.env[key])
  }
}
loadDotenv({ quiet: true })
loadDotenv({ path: ".env.local", override: true, quiet: true })
for (const [key, v] of shellEnv) {
  if (v === undefined || v === "") delete process.env[key]
  else process.env[key] = v
}

const logger = createLogger("cli")

function printZodError(cmd: string, err: z.ZodError): void {
  console.error(chalk.red(`${cmd}: validation failed`))
  console.error(chalk.dim(JSON.stringify(err.flatten(), null, 2)))
}

function emitIngestJson(r: Awaited<ReturnType<typeof ingestSource>>): void {
  if (!r.ok) {
    process.stdout.write(`${JSON.stringify({ ok: false, error: r.error.message })}\n`)
    process.exit(1)
  }
  process.stdout.write(
    `${JSON.stringify({ ok: true, sourceId: r.data.sourceId, isDuplicate: r.data.isDuplicate })}\n`,
  )
}

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf-8"),
) as {
  version: string
}

const program = new Command()
  .name("compendium")
  .description("Compendium / LabWiki CLI")
  .version(version)

program.hook("preAction", async () => {
  try {
    const env = parseEnv()
    const p = resolveLlmProvider(env)
    if (p) logger.info({ llmProvider: p }, "LLM provider active")
    else {
      const msg =
        "No LLM API keys — offline mode: compile is a raw passthrough; answer returns vault excerpts."
      logger.warn(msg)
      console.warn(chalk.yellow(msg))
    }
  } catch (e) {
    logger.warn({ err: String(e) }, "LLM provider resolution warning")
  }
})

async function withPorts<T>(
  fn: (p: Awaited<ReturnType<typeof buildPorts>>) => Promise<T>,
): Promise<T> {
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
        console.log(
          chalk.yellow("  Nothing matched — add supported files under this path and retry."),
        )
      }
    },
    onFileStart: ({ file, index, total }) => {
      const name = basename(file)
      const pathLine = name === file ? "" : chalk.dim(`\n             ${file}`)
      console.log(`${chalk.cyan(`  [${index}/${total}]`)} ${name}${pathLine}`)
    },
    onFileComplete: ({ outcome, sourceId, message }) => {
      if (outcome === "processed") {
        console.log(
          chalk.green(`             ✓ wrote raw`) + chalk.dim(sourceId ? ` → ${sourceId}` : ""),
        )
      } else if (outcome === "skipped") {
        console.log(
          chalk.yellow(`             ○ duplicate (skipped)`) +
            chalk.dim(sourceId ? ` — ${sourceId}` : ""),
        )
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
  .option("--json", "Machine-readable JSON output")
  .action(async (uri: string, opts: { json?: boolean }) => {
    const parsed = uriSchema.safeParse({ uri, profile: "auto" as const })
    if (!parsed.success) return printZodError("ingest url", parsed.error)
    const r = await withPorts(async (p) =>
      ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "auto",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      ),
    )
    if (opts.json) return emitIngestJson(r)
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
  .option("--json", "Machine-readable JSON output")
  .action(async (url: string, opts: { json?: boolean }) => {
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
    if (opts.json) return emitIngestJson(r)
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("pdf <pathOrUrl>")
  .description("Ingest PDF from file path or https URL")
  .option("--json", "Machine-readable JSON output")
  .action(async (pathOrUrl: string, opts: { json?: boolean }) => {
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
    if (opts.json) return emitIngestJson(r)
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("file <path>")
  .description("Ingest local file (md, html, pdf, epub via pandoc, …)")
  .option("--json", "Machine-readable JSON output")
  .action(async (path: string, opts: { json?: boolean }) => {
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
    if (opts.json) return emitIngestJson(r)
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("crawl <url>")
  .description("Ingest a web page without gist or PDF detection (alias of article)")
  .option("--json", "Machine-readable JSON output")
  .action(async (url: string, opts: { json?: boolean }) => {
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
    if (opts.json) return emitIngestJson(r)
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.sourceId}`))
  })

ingest
  .command("article <url>")
  .description("Ingest a web page without gist or PDF detection (same as crawl)")
  .option("--json", "Machine-readable JSON output")
  .action(async (url: string, opts: { json?: boolean }) => {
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
    if (opts.json) return emitIngestJson(r)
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
        chalk.dim(
          "  Next: pnpm compendium compile-batch  (or compile each sourceId with compendium compile <id>)",
        ),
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
        chalk.dim(
          "  Next: pnpm compendium compile-batch  (or compile each sourceId with compendium compile <id>)",
        ),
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
          payload: { sourceId, pageKind, branch: "main" },
        },
        { vault: p.vault, processing: p.processing },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ ${r.data.pageId} — ${r.data.title}`))
    console.log(
      chalk.dim(
        `  ${r.data.vaultPath} mode=${r.data.mode} indexUpdated=${r.data.indexUpdated} (${r.durationMs}ms)`,
      ),
    )
    if (r.data.mode === "passthrough") {
      console.warn(
        chalk.yellow(
          "  Compile used passthrough (no LLM): wiki page content matches raw source. Set OPENAI_API_KEY or ANTHROPIC_API_KEY for LLM compile.",
        ),
      )
    }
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
    "concept",
  )
  .action(async (opts: { skipSkipped?: boolean; pageKind?: string }) => {
    const pk = PageKindSchema.safeParse(opts.pageKind ?? "concept")
    const pageKind = pk.success ? pk.data : "concept"
    const includeSkipped = !opts.skipSkipped
    console.log(
      chalk.dim(
        `Compile batch from inbox manifest (pageKind=${pageKind}, includeSkipped=${includeSkipped})…`,
      ),
    )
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
        { vaultPath: p.vaultPath, retrieval: p.retrieval },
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
        {
          vaultPath: p.vaultPath,
          vault: p.vault,
          retrieval: p.retrieval,
          ...(resolveLlmProvider() ? { llm: p.llm } : {}),
        },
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
  .command("verify")
  .description("Verify an answer against vault context (deterministic or LLM judge)")
  .requiredOption("-q, --question <text>", "Original question")
  .requiredOption("-a, --answer <text>", "Answer to verify")
  .action(async (opts: { question: string; answer: string }) => {
    const r = await withPorts(async (p) =>
      verifyAnswer(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { question: opts.question, answer: opts.answer },
        },
        { vaultPath: p.vaultPath, retrieval: p.retrieval, llm: p.llm },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    const color =
      r.data.verdict === "keep"
        ? chalk.green
        : r.data.verdict === "revise"
          ? chalk.yellow
          : chalk.red
    console.log(color(`Verdict: ${r.data.verdict}`))
    console.log(
      chalk.dim(`Overlap: ${Math.round(r.data.overlapScore * 100)}% | Hits: ${r.data.hitCount}`),
    )
    console.log(r.data.rationale)
  })

program
  .command("research")
  .description("LabWiki: run research.yaml via Docker and write wiki run page on a branch")
  .requiredOption("-c, --config <path>", "Path to research.yaml")
  .requiredOption("-w, --workspace <path>", "Host directory mounted at /work in container")
  .option("-i, --image <name>", "Docker image", "node:24-bookworm")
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
            dockerImage: opts.image ?? "node:24-bookworm",
          },
        },
        { vault: p.vault, llm: p.llm },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ Run ${r.data.runId} on ${r.data.branch}`))
    console.log(chalk.dim(JSON.stringify(r.data, null, 2)))
  })

program
  .command("queue-compile <sourceId> [pageKind]")
  .description("Enqueue a compile job via BullMQ (requires REDIS_URL)")
  .action(async (sourceId: string, pageKindArg = "concept") => {
    const redisUrl = process.env.REDIS_URL
    if (!redisUrl) {
      console.error(
        chalk.red(
          "REDIS_URL not set. Use `compendium compile` for sync compile, or set REDIS_URL to enqueue.",
        ),
      )
      process.exit(1)
    }
    const pk = PageKindSchema.safeParse(pageKindArg)
    const pageKind = pk.success ? pk.data : ("concept" as const)
    const { createCompileQueue, buildCompileJobData } = await import("@alexander-llm/workers")
    const queue = createCompileQueue(redisUrl)
    const jobData = buildCompileJobData({ sourceId, pageKind, branch: "main" }, "cli")
    await queue.add(jobData.jobId, jobData)
    await queue.close()
    console.log(chalk.green(`✓ Enqueued compile job ${jobData.jobId}`))
    console.log(chalk.dim(`  sourceId=${sourceId}  pageKind=${pageKind}`))
    console.log(chalk.dim("  Worker will process when running (pnpm worker)"))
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

program
  .command("doctor")
  .description(
    "Check environment health (Node, pnpm, git, vault, .env, LLM keys, MarkItDown, Docker)",
  )
  .option("--fix", "Apply non-destructive auto-fixes (create .env, init vault)")
  .option("--json", "Output machine-readable JSON report")
  .action(async (opts: { fix?: boolean; json?: boolean }) => {
    if (opts.fix) {
      await runDoctorFix(REPO_ROOT)
    }
    const report = await runDoctorChecks(REPO_ROOT)
    if (opts.json) {
      console.log(JSON.stringify(report, null, 2))
    } else {
      printDoctorReport(report)
    }
    if (report.critical) process.exit(1)
  })

program
  .command("onboard")
  .description("Interactive first-run setup: vault path, LLM provider, key write to .env.local")
  .option("--defaults", "Non-interactive mode — use defaults or existing .env.local values")
  .action(async (opts: { defaults?: boolean }) => {
    await runOnboard({ root: REPO_ROOT, defaults: Boolean(opts.defaults) })
  })

program
  .command("debate")
  .description("Debate a question: pro/con positions + synthesis from vault context")
  .requiredOption("-q, --question <text>", "Question to debate")
  .action(async (opts: { question: string }) => {
    const r = await withPorts(async (p) =>
      debateQuestion(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { question: opts.question },
        },
        {
          vaultPath: p.vaultPath,
          retrieval: p.retrieval,
          ...(resolveLlmProvider() ? { llm: p.llm } : {}),
        },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.bold(`\nDebate: ${r.data.question}\n`))
    for (const pos of r.data.positions) {
      const icon = pos.stance === "pro" ? chalk.green("PRO") : chalk.red("CON")
      console.log(`${icon}  ${pos.summary}`)
      for (const ev of pos.evidence) console.log(chalk.dim(`     • ${ev}`))
    }
    console.log(chalk.cyan(`\nSynthesis: ${r.data.synthesis}`))
    if (r.data.hits.length > 0) {
      console.log(chalk.dim(`\n${r.data.hits.length} vault page(s) consulted.`))
    }
  })

const watchlistCmd = program.command("watchlist").description("Manage vault watchlists")

watchlistCmd
  .command("list")
  .description("List all watchlists")
  .action(async () => {
    const r = await withPorts(async (p) =>
      listWatchlists(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {},
        },
        { vault: p.vault },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    if (r.data.watchlists.length === 0) {
      console.log(
        chalk.dim(
          "No watchlists. Create one with: compendium watchlist add --name <name> --queries <q1,q2>",
        ),
      )
      return
    }
    for (const wl of r.data.watchlists) {
      console.log(chalk.cyan(wl.name) + chalk.dim(` (${wl.id})`))
      for (const q of wl.queries) console.log(chalk.dim(`  • ${q}`))
    }
  })

watchlistCmd
  .command("add")
  .description("Create or update a watchlist")
  .requiredOption("-n, --name <name>", "Watchlist name")
  .requiredOption("--queries <queries>", "Comma-separated search queries")
  .option("--id <id>", "Watchlist id (for updates)")
  .action(async (opts: { name: string; queries: string; id?: string }) => {
    const queries = opts.queries
      .split(",")
      .map((q) => q.trim())
      .filter(Boolean)
    if (queries.length === 0) {
      console.error(chalk.red("At least one query is required."))
      process.exit(1)
    }
    const r = await withPorts(async (p) =>
      upsertWatchlist(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { name: opts.name, queries, id: opts.id },
        },
        { vault: p.vault },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.green(`✓ Watchlist "${r.data.watchlist.name}" (${r.data.watchlist.id})`))
    console.log(chalk.dim(`  queries: ${r.data.watchlist.queries.join(", ")}`))
  })

watchlistCmd
  .command("run <id>")
  .description("Run a watchlist: search each query and summarize hits")
  .action(async (id: string) => {
    const r = await withPorts(async (p) =>
      runWatchlist(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: { id },
        },
        { vault: p.vault, vaultPath: p.vaultPath, retrieval: p.retrieval },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
    console.log(chalk.bold(r.data.summary))
    for (const qr of r.data.results) {
      console.log(chalk.cyan(`\n  "${qr.query}"`) + chalk.dim(` — ${qr.hitCount} hit(s)`))
      for (const h of qr.topHits) {
        console.log(chalk.dim(`    • ${h.title} (${h.vaultPath})`))
      }
    }
  })

program
  .command("heal")
  .description(
    "Repair vault skeleton: restore missing system files (index.md, journal.jsonl, etc.)",
  )
  .action(async () => {
    const r = await withPorts(async (p) =>
      healVault(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "cli",
          payload: {},
        },
        { vault: p.vault },
      ),
    )
    if (!r.ok) {
      console.error(chalk.red(r.error.message))
      process.exit(1)
    }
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
  })

program.parse()
