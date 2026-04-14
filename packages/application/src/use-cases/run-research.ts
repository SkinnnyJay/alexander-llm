import { readFileSync } from "fs"
import { resolve } from "path"
import { randomUUID, createHash } from "crypto"
import { execFile } from "child_process"
import { promisify } from "util"
import { z } from "zod"
import { parse as parseYaml } from "yaml"
import { ServiceInputSchema, ServiceOutputSchema, ResearchConfigSchema } from "@alexander-llm/contracts"
import type { VaultPort } from "../ports"
import { assertActor } from "../policy"
import { createError } from "@alexander-llm/errors"
import type { CompendiumConfig } from "@alexander-llm/config"
import {
  getPromptPath,
  loadPromptFile,
  parseEnv,
  resolveLlmProvider,
} from "@alexander-llm/config"
import { completeText } from "@alexander-llm/providers"

function generatePageId(pageKind: string, title: string, sourceIds: string[]): string {
  const input = pageKind + title + sourceIds.join(",")
  return "pg_" + createHash("sha256").update(input).digest("hex").slice(0, 12)
}

function buildPageVaultPath(pageKind: string, pageId: string): string {
  const KIND_TO_FOLDER: Record<string, string> = {
    entity: "entities",
    concept: "concepts",
    synthesis: "syntheses",
    notebook: "notebooks",
    run: "runs",
  }
  const folder = KIND_TO_FOLDER[pageKind] ?? "pages"
  return `wiki/${folder}/${pageId}.md`
}

function buildFrontmatter(fields: Record<string, unknown>): string {
  const lines = ["---"]
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue
    if (Array.isArray(value)) {
      lines.push(`${key}:`)
      for (const item of value) lines.push(`  - ${item}`)
    } else {
      lines.push(`${key}: ${JSON.stringify(value)}`)
    }
  }
  lines.push("---")
  return lines.join("\n")
}

const execFileAsync = promisify(execFile)

const RunResearchPayloadSchema = z.object({
  researchYamlPath: z.string().min(1),
  hostWorkspace: z.string().min(1),
  dockerImage: z.string().default("node:22-bookworm"),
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
  const cmd = ["docker", "run", "--rm", "-v", `${hostWs}:/work`, "-w", "/work", image, ...cfg.runCommand]

  let stdout = ""
  let stderr = ""
  try {
    const res = await execFileAsync(cmd[0]!, cmd.slice(1), {
      maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, CI: process.env["CI"] ?? "" },
    })
    stdout = res.stdout?.toString() ?? ""
    stderr = res.stderr?.toString() ?? ""
  } catch (e: unknown) {
    const err = e as { stdout?: Buffer; stderr?: Buffer; message?: string }
    stdout = err.stdout?.toString() ?? ""
    stderr = err.stderr?.toString() ?? ""
    return {
      ok: false,
      error: createError(
        "COMPILE_FAILED",
        "infra",
        `Docker run failed: ${err.message ?? String(e)}\n${stderr.slice(0, 2000)}`,
        { stdout: stdout.slice(0, 4000) },
        e,
      ),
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
    if (metric !== null && resolveLlmProvider(env)) {
      const path = getPromptPath("judge", ports.config, ports.repoRoot)
      const system = loadPromptFile(path, DEFAULT_JUDGE)
      const user = JSON.stringify({
        metric,
        baseline: baseline ?? null,
        better: cfg.better,
        stdoutTail: combined.slice(-6000),
      })
      const raw = await completeText({
        role: "judge",
        system,
        user,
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

  await ports.vault.appendJournal({
    requestId: randomUUID(),
    requestedAt: now,
    actor: input.actor,
    payload: {
      entries: [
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
      ],
    },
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
