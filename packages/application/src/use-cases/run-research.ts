import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import {
  type Actor,
  DEFAULT_BRANCH,
  type ResearchConfig,
  ServiceInputSchema,
  ServiceOutputSchema,
  VaultPageKindSchema,
} from "@alexander-llm/contracts"
import { type AppError, createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { z } from "zod"
import { assertActor } from "../policy"
import type { LlmPort, RunnerPort, VaultPort } from "../ports"
import { errorResponse, okResponse } from "../respond"
import { loadResearchConfig } from "./research/config"
import {
  type ContainerLimits,
  dockerCommand,
  dockerFailure,
  execDocker,
  type Workspace,
} from "./research/docker"
import { extractMetric, JudgeDecisionSchema, judgeRun } from "./research/judge"
import { buildRunPage, journalRun, type RunPage, type RunRecord } from "./research/record"

const DEFAULT_IMAGE = "node:24-bookworm"
/** Characters that would end or add a field in docker's `-v host:container:mode` value. */
const UNSAFE_MOUNT_PATH = /[:,\r\n]/
const IMAGE_REFERENCE = /^[a-zA-Z0-9][a-zA-Z0-9._/:@-]*$/
const RUN_ID_CHARS = 8
const STDOUT_TAIL_CHARS = 4000

const RunResearchPayloadSchema = z.object({
  researchYamlPath: z.string().min(1),
  hostWorkspace: z.string().min(1),
  // A leading "-" would make `docker run` parse the image as a flag.
  dockerImage: z.string().regex(IMAGE_REFERENCE).default(DEFAULT_IMAGE),
})

export const RunResearchInputSchema = ServiceInputSchema(RunResearchPayloadSchema)
export const RunResearchOutputSchema = ServiceOutputSchema(
  z.object({
    runId: z.string(),
    branch: z.string(),
    metric: z.number().nullable(),
    judgeDecision: JudgeDecisionSchema,
    judgeRationale: z.string(),
    runPagePath: z.string(),
    stdoutTail: z.string(),
  }),
)

export type RunResearchInput = z.infer<typeof RunResearchInputSchema>
export type RunResearchOutput = z.infer<typeof RunResearchOutputSchema>

type Ports = {
  vault: VaultPort
  config?: unknown
  repoRoot?: string
  runner?: RunnerPort
  llm?: LlmPort
}

type Failure = { error: AppError }

function isFailure(result: object): result is Failure {
  return "error" in result
}

function createBranch(vault: VaultPort, actor: Actor, name: string) {
  return vault.branch({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor,
    payload: { name, from: DEFAULT_BRANCH },
  })
}

function limitsOf({ network, memory, pidsLimit }: ResearchConfig): ContainerLimits {
  return { network, memory, pidsLimit }
}

async function runExperiment(
  workspace: Omit<Workspace, "writable" | "limits">,
  config: ResearchConfig,
  runner: RunnerPort | undefined,
): Promise<{ output: string } | Failure> {
  const writable = Boolean(config.patchCommand)
  const command = dockerCommand(
    { ...workspace, writable, limits: limitsOf(config) },
    config.runCommand,
  )
  try {
    const { stdout, stderr } = await execDocker(command, runner)
    return { output: `${stdout}\n${stderr}` }
  } catch (e: unknown) {
    return { error: dockerFailure(e, limitsOf(config)) }
  }
}

/** Returns the patch command when it ran; a failed patch does not fail the run. */
async function applyPatch(
  workspace: Omit<Workspace, "writable" | "limits">,
  record: RunRecord,
  runner: RunnerPort | undefined,
): Promise<string[] | null> {
  const patch = record.config.patchCommand
  if (!record.accepted || !patch) return null
  try {
    const writable = { ...workspace, writable: true, limits: limitsOf(record.config) }
    await execDocker(dockerCommand(writable, patch), runner)
    return patch
  } catch {
    return null
  }
}

function writeRunPage(vault: VaultPort, actor: Actor, record: RunRecord, page: RunPage) {
  return vault.writePage({
    requestId: randomUUID(),
    requestedAt: page.now,
    actor,
    payload: {
      pageId: page.pageId,
      pageKind: VaultPageKindSchema.enum.run,
      vaultPath: page.vaultPath,
      content: page.content,
      message: `labwiki.run(${record.runId}): ${record.judgement.decision}`,
      branch: record.branch,
    },
  })
}

function mergeRun(vault: VaultPort, actor: Actor, record: RunRecord) {
  return vault.merge({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor,
    payload: {
      from: record.branch,
      into: DEFAULT_BRANCH,
      message: `labwiki.run(${record.runId}): accept`,
    },
  })
}

async function evaluateRun(
  run: { runId: string; branch: string; config: ResearchConfig; output: string },
  llm: LlmPort | undefined,
): Promise<RunRecord> {
  const metric = extractMetric(run.output, run.config.metricRegex)
  const judgement = await judgeRun({ metric, output: run.output, config: run.config }, llm)
  const accepted = metric !== null && judgement.decision === JudgeDecisionSchema.enum.keep
  return { ...run, metric, judgement, accepted }
}

/** Patches, writes the run page and journal, and merges an accepted run. */
async function publishRun(
  input: RunResearchInput,
  ports: Ports,
  record: RunRecord,
  workspace: Omit<Workspace, "writable" | "limits">,
): Promise<{ page: RunPage } | Failure> {
  const actor = input.actor
  const appliedPatch = await applyPatch(workspace, record, ports.runner)
  const page = buildRunPage(record)
  const written = await writeRunPage(ports.vault, actor, record, page)
  if (!written.ok) return { error: written.error }

  const { commitHash } = written.data
  await journalRun(ports.vault, input, record, { page, commitHash, appliedPatch })

  if (!record.accepted) return { page }
  const merged = await mergeRun(ports.vault, actor, record)
  return merged.ok ? { page } : { error: merged.error }
}

export async function runResearch(
  input: RunResearchInput,
  ports: Ports,
): Promise<RunResearchOutput> {
  const start = Date.now()
  assertActor(input.actor)

  if (!IMAGE_REFERENCE.test(input.payload.dockerImage)) {
    const message = `Invalid docker image: ${input.payload.dockerImage}`
    return errorResponse(
      input,
      start,
      createError(ErrorCodes.INVALID_INPUT, ErrorKinds.domain, message),
    )
  }
  if (UNSAFE_MOUNT_PATH.test(input.payload.hostWorkspace)) {
    const message = "hostWorkspace must not contain ':', ',' or a line break"
    return errorResponse(
      input,
      start,
      createError(ErrorCodes.INVALID_INPUT, ErrorKinds.domain, message),
    )
  }
  const loaded = loadResearchConfig(input.payload.researchYamlPath)
  if (isFailure(loaded)) return errorResponse(input, start, loaded.error)
  const { config } = loaded

  const runId = randomUUID().slice(0, RUN_ID_CHARS)
  const branch = `research/run-${runId}`
  const branched = await createBranch(ports.vault, input.actor, branch)
  if (!branched.ok) return errorResponse(input, start, branched.error)

  const workspace = {
    host: resolve(input.payload.hostWorkspace),
    image: input.payload.dockerImage,
  }
  const run = await runExperiment(workspace, config, ports.runner)
  if (isFailure(run)) return errorResponse(input, start, run.error)

  const record = await evaluateRun({ runId, branch, config, output: run.output }, ports.llm)
  const published = await publishRun(input, ports, record, workspace)
  if (isFailure(published)) return errorResponse(input, start, published.error)

  return okResponse(input, start, {
    runId,
    branch,
    metric: record.metric,
    judgeDecision: record.judgement.decision,
    judgeRationale: record.judgement.rationale,
    runPagePath: published.page.vaultPath,
    stdoutTail: run.output.slice(-STDOUT_TAIL_CHARS),
  })
}
