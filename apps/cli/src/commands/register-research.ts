import { runResearch } from "@alexander-llm/application"
import { DEFAULT_BRANCH } from "@alexander-llm/contracts"
import { PageKindSchema } from "@alexander-llm/domain"
import chalk from "chalk"
import type { Command } from "commander"
import { CLI_ACTOR } from "../constants"
import { buildPorts } from "../di"
import { cliRequest, fail, unwrap } from "../output"
import { toPageKind } from "./register-compile"

const DEFAULT_IMAGE = "node:24-bookworm"

async function research(config: string, workspace: string, image: string): Promise<void> {
  const p = await buildPorts()
  const r = unwrap(
    await runResearch(
      cliRequest({ researchYamlPath: config, hostWorkspace: workspace, dockerImage: image }),
      { vault: p.vault, llm: p.llm },
    ),
  )
  console.log(chalk.green(`✓ Run ${r.data.runId} on ${r.data.branch}`))
  console.log(chalk.dim(JSON.stringify(r.data, null, 2)))
}

async function enqueueCompile(sourceId: string, pageKindArg: string): Promise<void> {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) {
    fail(
      "REDIS_URL not set. Use `compendium compile` for sync compile, or set REDIS_URL to enqueue.",
    )
  }
  const pageKind = toPageKind(pageKindArg)
  const { createCompileQueue, buildCompileJobData } = await import("@alexander-llm/workers")
  const queue = createCompileQueue(redisUrl)
  const jobData = buildCompileJobData({ sourceId, pageKind, branch: DEFAULT_BRANCH }, CLI_ACTOR)
  await queue.add(jobData.jobId, jobData)
  await queue.close()
  console.log(chalk.green(`✓ Enqueued compile job ${jobData.jobId}`))
  console.log(chalk.dim(`  sourceId=${sourceId}  pageKind=${pageKind}`))
  console.log(chalk.dim("  Worker will process when running (pnpm worker)"))
}

export function registerResearchCommands(program: Command): void {
  program
    .command("research")
    .description("LabWiki: run research.yaml via Docker and write wiki run page on a branch")
    .requiredOption("-c, --config <path>", "Path to research.yaml")
    .requiredOption("-w, --workspace <path>", "Host directory mounted at /work in container")
    .option("-i, --image <name>", "Docker image", DEFAULT_IMAGE)
    .action(async (opts: { config: string; workspace: string; image?: string }) => {
      await research(opts.config, opts.workspace, opts.image ?? DEFAULT_IMAGE)
    })

  program
    .command("queue-compile <sourceId> [pageKind]")
    .description("Enqueue a compile job via BullMQ (requires REDIS_URL)")
    .action(async (sourceId: string, pageKindArg: string = PageKindSchema.enum.concept) => {
      await enqueueCompile(sourceId, pageKindArg)
    })
}
