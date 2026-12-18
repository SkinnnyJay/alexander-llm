import type { ResearchConfig } from "@alexander-llm/contracts"
import { escapePromptDelimiters } from "@alexander-llm/domain"
import { z } from "zod"
import type { LlmPort } from "../../ports"

export const JudgeDecisionSchema = z.enum(["keep", "discard"])

export type JudgeDecision = z.infer<typeof JudgeDecisionSchema>

const { keep, discard } = JudgeDecisionSchema.enum

const DEFAULT_JUDGE = `You are a research judge. Given metric, baseline, and direction (lower|higher is better), reply with JSON only: {"decision":"keep"|"discard","rationale":"one sentence"}`

const OUTPUT_TAIL_CHARS = 6000

export interface Judgement {
  decision: JudgeDecision
  rationale: string
}

export function extractMetric(output: string, pattern: string): number | null {
  const captured = output.match(new RegExp(pattern, "m"))?.[1]
  if (!captured) return null
  const value = Number(captured)
  return Number.isFinite(value) ? value : null
}

function deterministicDecision(metric: number, config: ResearchConfig): JudgeDecision {
  const baseline = config.baselineMetric
  if (baseline === undefined) return keep
  if (config.better === "lower") return metric <= baseline ? keep : discard
  return metric >= baseline ? keep : discard
}

function deterministicJudge(metric: number | null, config: ResearchConfig): Judgement {
  if (metric === null) {
    return {
      decision: keep,
      rationale: "No metric matched metricRegex; default keep, left unverified on its branch.",
    }
  }
  const decision = deterministicDecision(metric, config)
  const baseline = config.baselineMetric ?? "n/a"
  const rationale = `Deterministic: metric ${metric} vs baseline ${baseline} (${config.better} is better) → ${decision}`
  return { decision, rationale }
}

async function askJudge(
  llm: LlmPort,
  user: string,
  fallback: Judgement,
  metricDecides: boolean,
): Promise<Judgement> {
  const raw = await llm.completeText({ role: "judge", system: DEFAULT_JUDGE, user })
  const json = raw.match(/\{[\s\S]*\}/)?.[0]
  if (!json) return fallback
  const reply = JSON.parse(json) as { decision?: string; rationale?: string }
  const decision = JudgeDecisionSchema.safeParse(reply.decision)
  if (!decision.success) return fallback
  return {
    decision: metricDecides ? fallback.decision : decision.data,
    rationale: reply.rationale ?? fallback.rationale,
  }
}

/**
 * With a baseline the metric decides and the model only words the rationale, since the run
 * output it reads is untrusted. Without one the model's usable decision stands.
 */
export async function judgeRun(
  run: { metric: number | null; output: string; config: ResearchConfig },
  llm: LlmPort | undefined,
): Promise<Judgement> {
  const { metric, output, config } = run
  const fallback = deterministicJudge(metric, config)
  if (metric === null || !llm) return fallback
  try {
    const payload = JSON.stringify({
      metric,
      baseline: config.baselineMetric ?? null,
      better: config.better,
      stdoutTail: output.slice(-OUTPUT_TAIL_CHARS),
    })
    const user = `<run-output>\n${escapePromptDelimiters(payload)}\n</run-output>`
    return await askJudge(llm, user, fallback, config.baselineMetric !== undefined)
  } catch {
    return fallback
  }
}
