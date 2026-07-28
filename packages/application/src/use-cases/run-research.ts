import { readFileSync } from "fs"
import { resolve } from "path"
import { randomUUID } from "crypto"
import { execFile } from "child_process"
import { promisify } from "util"
import { z } from "zod"
import { parse as parseYaml } from "yaml"
import { ServiceInputSchema, ServiceOutputSchema, ResearchConfigSchema } from "@alexander-llm/contracts"
import type { VaultPort, RunnerPort, LlmPort } from "../ports"
import { assertActor } from "../policy"
import { createError } from "@alexander-llm/errors"
import type { CompendiumConfig } from "@alexander-llm/config"
import {
  getPromptPath,
  loadPromptFile,
  parseEnv,
  resolveLlmProvider,
} from "@alexander-llm/config"
import { generatePageId, buildPageVaultPath, buildFrontmatter } from "@alexander-llm/domain"
import { RUNNER_DEFAULT_TIMEOUT_MS } from "../constants"

const execFileAsync = promisify(execFile)

const RunResearchPayloadSchema = z.object({
  researchYamlPath: z.string().min(1),
  hostWorkspace: z.string().min(1),
  dockerImage: z.string().default("node:24-bookworm"),
})

export const RunResearchInputSchema = ServiceInputSchema(RunResearchPayloadSchema)
export const RunResearchOutputSchema = ServiceOutputSchema(
  z.object({
    runId: z.string(),
    branch: z.string(),
    metric: z.number().nullable(),
    judgeDecision: z.enum(["keep", "discard"]),
    judgeRationale: z.string(),
    runPagePath: z.string(),
    stdoutTail: z.string(),
  }),
)

export type RunResearchInput = z.infer<typeof RunResearchInputSchema>
export type RunResearchOutput = z.infer<typeof RunResearchOutputSchema>

const DEFAULT_JUDGE = `You are a research judge. Given metric, baseline, and direction (lower|higher is better), reply with JSON only: {"decision":"keep"|"discard","rationale":"one sentence"}`

function deterministicJudge(
  metric: number,
  baseline: number | undefined,
  better: "lower" | "higher",
): "keep" | "discard" {
  if (baseline === undefined) return "keep"
  if (better === "lower") return metric <= baseline ? "keep" : "discard"
  return metric >= baseline ? "keep" : "discard"
}

export async function runResearch(
  input: RunResearchInput,
  ports: {
    vault: VaultPort
    config: CompendiumConfig
    repoRoot: string
    runner?: RunnerPort
    llm?: LlmPort
  },
): Promise<RunResearchOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const yamlPath = resolve(input.payload.researchYamlPath)
  let cfgRaw: unknown
  try {
    cfgRaw = parseYaml(readFileSync(yamlPath, "utf-8"))
  } catch (e) {
    return {
      ok: false,
      error: createError("INVALID_INPUT", "domain", `Invalid research.yaml: ${String(e)}`, {}, e),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  const parsedCfg = ResearchConfigSchema.safeParse(cfgRaw)
  if (!parsedCfg.success) {
    return {
      ok: false,
      error: createError("INVALID_INPUT", "domain", parsedCfg.error.message),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }
  const cfg = parsedCfg.data

  const runId = randomUUID().slice(0, 8)
  const branch = `research/run-${runId}`
  const br = await ports.vault.branch({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor: input.actor,
    payload: { name: branch, from: "main" },
  })
  if (!br.ok) {
    return {
      ok: false,
      error: br.error,
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  const hostWs = resolve(input.payload.hostWorkspace)
  const image = input.payload.dockerImage
  const mountFlag = cfg.patchCommand ? `${hostWs}:/work` : `${hostWs}:/work:ro`
  const cmd = ["docker", "run", "--rm", "-v", mountFlag, "-w", "/work", image, ...cfg.runCommand]

  const dockerTimeoutMs = RUNNER_DEFAULT_TIMEOUT_MS

  let stdout = ""
  let stderr = ""
  try {
    if (ports.runner) {
      const res = await ports.runner.exec(cmd, dockerTimeoutMs)
      stdout = res.stdout
      stderr = res.stderr
    } else {
      const res = await execFileAsync(cmd[0]!, cmd.slice(1), {
        maxBuffer: 32 * 1024 * 1024,
        timeout: dockerTimeoutMs,
        env: { ...process.env, CI: process.env["CI"] ?? "" },
      })
      stdout = res.stdout?.toString() ?? ""
      stderr = res.stderr?.toString() ?? ""
    }
  } catch (e: unknown) {
    const err = e as { stdout?: Buffer; stderr?: Buffer; message?: string; killed?: boolean }
    stdout = err.stdout?.toString() ?? ""
    stderr = err.stderr?.toString() ?? ""
    const msg = err.killed
      ? `Docker run timed out after ${dockerTimeoutMs / 1000}s`
      : `Docker run failed: ${err.message ?? String(e)}\n${stderr.slice(0, 2000)}`
    return {
      ok: false,
      error: createError("COMPILE_FAILED", "infra", msg, { stdout: stdout.slice(0, 4000) }, e),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  const combined = `${stdout}\n${stderr}`
  const re = new RegExp(cfg.metricRegex, "m")
  const m = combined.match(re)
  let metric: number | null = null
  if (m?.[1]) {
    const n = Number(m[1])
    if (!Number.isNaN(n)) metric = n
  }

  const baseline = cfg.baselineMetric
  let judgeDecision = metric !== null ? deterministicJudge(metric, baseline, cfg.better) : "keep"
  let judgeRationale =
    metric === null
      ? "No metric matched metricRegex; default keep."
      : `Deterministic: metric ${metric} vs baseline ${baseline ?? "n/a"} (${cfg.better} is better) → ${judgeDecision}`

  try {
    const env = parseEnv()
    const userContent = `<run-output>\n${JSON.stringify({
      metric,
      baseline: baseline ?? null,
      better: cfg.better,
      stdoutTail: combined.slice(-6000),
    })}\n</run-output>`

    if (metric !== null && ports.llm) {
      const path = getPromptPath("judge", ports.config, ports.repoRoot)
      const system = loadPromptFile(path, DEFAULT_JUDGE)
      const raw = await ports.llm.completeText({ role: "judge", system, user: userContent })
      const jsonMatch = raw.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const j = JSON.parse(jsonMatch[0]!) as { decision?: string; rationale?: string }
        if (j.decision === "keep" || j.decision === "discard") {
          judgeDecision = j.decision
          judgeRationale = j.rationale ?? judgeRationale
        }
      }
    } else if (metric !== null && resolveLlmProvider(env)) {
      const { completeText } = await import("@alexander-llm/providers")
      const path = getPromptPath("judge", ports.config, ports.repoRoot)
      const system = loadPromptFile(path, DEFAULT_JUDGE)
      const raw = await completeText({
        role: "judge",
        system,
        user: userContent,
        config: ports.config,
      })
      const jsonMatch = raw.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const j = JSON.parse(jsonMatch[0]!) as { decision?: string; rationale?: string }
        if (j.decision === "keep" || j.decision === "discard") {
          judgeDecision = j.decision
          judgeRationale = j.rationale ?? judgeRationale
        }
      }
    }
  } catch {
    /* keep deterministic */
  }

  let patchApplied = false
  if (judgeDecision === "keep" && cfg.patchCommand) {
    const patchCmd = ["docker", "run", "--rm", "-v", `${hostWs}:/work`, "-w", "/work", image, ...cfg.patchCommand]
    try {
      if (ports.runner) {
        await ports.runner.exec(patchCmd, dockerTimeoutMs)
      } else {
        await execFileAsync(patchCmd[0]!, patchCmd.slice(1), {
          maxBuffer: 32 * 1024 * 1024,
          timeout: dockerTimeoutMs,
          env: { ...process.env, CI: process.env["CI"] ?? "" },
        })
      }
      patchApplied = true
    } catch {
      /* patch failed — continue without it, journal records the attempt */
    }
  }

  const title = `Research run ${runId}`
  const pageId = generatePageId("run", title, [runId])
  const vaultPath = buildPageVaultPath("run", pageId)
  const now = new Date().toISOString()
  const pageBody = `${buildFrontmatter({
    id: pageId,
    kind: "run",
    title,
    status: judgeDecision,
    sourceIds: [],
    claimIds: [],
    backlinks: cfg.targetFiles,
    version: 1,
    createdAt: now,
    updatedAt: now,
  })}

# ${title}

- **Branch:** \`${branch}\`
- **Metric:** ${metric === null ? "(none)" : String(metric)}
- **Decision:** ${judgeDecision}
- **Rationale:** ${judgeRationale}

## Command

\`${cfg.runCommand.join(" ")}\`

## Log tail

\`\`\`
${combined.slice(-8000)}
\`\`\`
`

  const wr = await ports.vault.writePage({
    requestId: randomUUID(),
    requestedAt: now,
    actor: input.actor,
    payload: {
      pageId,
      pageKind: "run",
      vaultPath,
      content: pageBody,
      message: `labwiki.run(${runId}): ${judgeDecision}`,
      branch,
    },
  })
  if (!wr.ok) {
    return {
      ok: false,
      error: wr.error,
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  const journalEntries: Array<{
    eventId: string
    eventKind: string
    entityId: string
    occurredAt: string
    committedAt: string
    commitHash: string
    summary: string
    meta: Record<string, unknown>
  }> = [
    {
      eventId: randomUUID(),
      eventKind: "labwiki.run",
      entityId: pageId,
      occurredAt: input.requestedAt,
      committedAt: now,
      commitHash: wr.data.commitHash,
      summary: `Research run ${runId}: ${judgeDecision}`,
      meta: { metric, branch },
    },
  ]
  if (patchApplied) {
    journalEntries.push({
      eventId: randomUUID(),
      eventKind: "labwiki.patch",
      entityId: pageId,
      occurredAt: now,
      committedAt: now,
      commitHash: wr.data.commitHash,
      summary: `Patch applied for run ${runId}`,
      meta: { patchCommand: cfg.patchCommand!.join(" ") },
    })
  }
  await ports.vault.appendJournal({
    requestId: randomUUID(),
    requestedAt: now,
    actor: input.actor,
    payload: { entries: journalEntries },
  })

  return {
    ok: true,
    data: {
      runId,
      branch,
      metric,
      judgeDecision,
      judgeRationale,
      runPagePath: vaultPath,
      stdoutTail: combined.slice(-4000),
    },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
