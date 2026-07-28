import { z } from "zod"
import { ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import type { RetrievalPort, LlmPort } from "../ports"
import { assertActor } from "../policy"
import type { CompendiumConfig } from "@alexander-llm/config"
import {
  getPromptPath,
  loadPromptFile,
  parseEnv,
  resolveLlmProvider,
} from "@alexander-llm/config"

export const VerifyVerdictSchema = z.enum(["keep", "revise", "reject"])
export type VerifyVerdict = z.infer<typeof VerifyVerdictSchema>

const VerifyPayloadSchema = z.object({
  question: z.string().min(1),
  answer: z.string().min(1),
})

export const VerifyAnswerInputSchema = ServiceInputSchema(VerifyPayloadSchema)
export const VerifyAnswerOutputSchema = ServiceOutputSchema(
  z.object({
    verdict: VerifyVerdictSchema,
    rationale: z.string(),
    hitCount: z.number(),
    overlapScore: z.number(),
  }),
)

export type VerifyAnswerInput = z.infer<typeof VerifyAnswerInputSchema>
export type VerifyAnswerOutput = z.infer<typeof VerifyAnswerOutputSchema>

const DEFAULT_VERIFY_PROMPT = `You are a fact-checker. Given the user's question, an answer, and vault context, judge whether the answer is well-supported. Respond with JSON: {"verdict":"keep"|"revise"|"reject","rationale":"..."}. "keep" = fully supported, "revise" = partially supported but needs improvement, "reject" = unsupported or contradicted.`

/**
 * Extract significant terms from text for deterministic overlap scoring.
 * Strips common stop-words and returns lowercased tokens >= 4 chars.
 */
export function extractTerms(text: string): Set<string> {
  const STOP = new Set([
    "this", "that", "with", "from", "have", "been", "were", "will",
    "would", "could", "should", "about", "which", "their", "there",
    "what", "when", "where", "your", "they", "them", "than", "then",
    "also", "each", "other", "into", "more", "some", "such", "only",
    "very", "does", "just", "most", "over", "much", "many", "well",
  ])
  const tokens = text.toLowerCase().match(/[a-z]{4,}/g) ?? []
  return new Set(tokens.filter((t) => !STOP.has(t)))
}

/**
 * Compute Jaccard-like overlap: |intersection| / |answer terms|.
 * Returns 0–1 where 1 means all answer terms appear in context.
 */
export function computeOverlap(answerTerms: Set<string>, contextTerms: Set<string>): number {
  if (answerTerms.size === 0) return 0
  let overlap = 0
  for (const t of answerTerms) {
    if (contextTerms.has(t)) overlap++
  }
  return overlap / answerTerms.size
}

/**
 * Deterministic verdict based on retrieval overlap.
 * Thresholds: >= 0.4 keep, >= 0.15 revise, else reject.
 */
export function deterministicVerdict(
  hitCount: number,
  overlapScore: number,
): { verdict: VerifyVerdict; rationale: string } {
  if (hitCount === 0) {
    return { verdict: "reject", rationale: "No vault pages matched the query — answer cannot be verified." }
  }
  if (overlapScore >= 0.4) {
    return { verdict: "keep", rationale: `Good coverage: ${Math.round(overlapScore * 100)}% of answer terms found in vault context.` }
  }
  if (overlapScore >= 0.15) {
    return { verdict: "revise", rationale: `Partial coverage: ${Math.round(overlapScore * 100)}% of answer terms found in vault context — consider revising unsupported claims.` }
  }
  return { verdict: "reject", rationale: `Low coverage: ${Math.round(overlapScore * 100)}% of answer terms found in vault context — answer appears unsupported.` }
}

export async function verifyAnswer(
  input: VerifyAnswerInput,
  ports: {
    vaultPath: string
    config: CompendiumConfig
    repoRoot: string
    retrieval?: RetrievalPort
    llm?: LlmPort
  },
): Promise<VerifyAnswerOutput> {
  const start = Date.now()
  assertActor(input.actor)

  let hits: Array<{ vaultPath: string; title: string; snippet: string; score: number }>
  let context: string
  if (ports.retrieval) {
    hits = await ports.retrieval.search(ports.vaultPath, input.payload.question, 10)
    context = await ports.retrieval.readSnippets(ports.vaultPath, hits, 8000)
  } else {
    const { searchVault, readSnippetsForHits } = await import("@alexander-llm/retrieval")
    hits = await searchVault(ports.vaultPath, input.payload.question, 10)
    context = await readSnippetsForHits(ports.vaultPath, hits, 8000)
  }

  const answerTerms = extractTerms(input.payload.answer)
  const contextTerms = extractTerms(context)
  const overlapScore = computeOverlap(answerTerms, contextTerms)

  let verdict: VerifyVerdict
  let rationale: string

  try {
    const env = parseEnv()
    if (ports.llm) {
      const path = getPromptPath("verify", ports.config, ports.repoRoot)
      const system = loadPromptFile(path, DEFAULT_VERIFY_PROMPT)
      const user = `<question>\n${input.payload.question}\n</question>\n\n<answer>\n${input.payload.answer}\n</answer>\n\n<vault-context>\n${context || "(no matching vault pages)"}\n</vault-context>`
      const raw = await ports.llm.completeText({ role: "verify", system, user })
      const parsed = parseJudgeResponse(raw)
      verdict = parsed.verdict
      rationale = parsed.rationale
    } else if (resolveLlmProvider(env)) {
      const { completeText } = await import("@alexander-llm/providers")
      const path = getPromptPath("verify", ports.config, ports.repoRoot)
      const system = loadPromptFile(path, DEFAULT_VERIFY_PROMPT)
      const user = `<question>\n${input.payload.question}\n</question>\n\n<answer>\n${input.payload.answer}\n</answer>\n\n<vault-context>\n${context || "(no matching vault pages)"}\n</vault-context>`
      const raw = await completeText({ role: "verify", system, user, config: ports.config })
      const parsed = parseJudgeResponse(raw)
      verdict = parsed.verdict
      rationale = parsed.rationale
    } else {
      const det = deterministicVerdict(hits.length, overlapScore)
      verdict = det.verdict
      rationale = det.rationale
    }
  } catch {
    const det = deterministicVerdict(hits.length, overlapScore)
    verdict = det.verdict
    rationale = `[LLM unavailable, deterministic fallback] ${det.rationale}`
  }

  return {
    ok: true,
    data: { verdict, rationale, hitCount: hits.length, overlapScore },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}

function parseJudgeResponse(raw: string): { verdict: VerifyVerdict; rationale: string } {
  try {
    const match = raw.match(/\{[\s\S]*\}/)
    if (match) {
      const obj = JSON.parse(match[0])
      const v = VerifyVerdictSchema.safeParse(obj.verdict)
      if (v.success) {
        return { verdict: v.data, rationale: String(obj.rationale ?? "") }
      }
    }
  } catch {
    // fall through to heuristic
  }
  const lower = raw.toLowerCase()
  if (lower.includes("reject")) return { verdict: "reject", rationale: raw.slice(0, 300) }
  if (lower.includes("revise")) return { verdict: "revise", rationale: raw.slice(0, 300) }
  return { verdict: "keep", rationale: raw.slice(0, 300) }
}
