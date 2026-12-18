import { ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import { escapePromptDelimiters } from "@alexander-llm/domain"
import { z } from "zod"
import { assertActor } from "../policy"
import type { LlmPort, RetrievalPort } from "../ports"
import { okResponse } from "../respond"
import { searchContext } from "./search-context"

export const VerifyVerdictSchema = z.enum(["keep", "revise", "reject"])
const { keep, revise, reject } = VerifyVerdictSchema.enum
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

/** Common words of four or more letters that say nothing about a claim. */
const STOP_WORDS = new Set(
  (
    "this that with from have been were will would could should about which their there " +
    "what when where your they them than then also each other into more some such only " +
    "very does just most over much many well"
  ).split(" "),
)

/**
 * Extract significant terms from text for deterministic overlap scoring.
 * Strips common stop-words and returns lowercased tokens >= 4 chars.
 */
export function extractTerms(text: string): Set<string> {
  const tokens = text.toLowerCase().match(/[a-z]{4,}/g) ?? []
  return new Set(tokens.filter((t) => !STOP_WORDS.has(t)))
}

/**
 * Compute term overlap: |intersection| / |answer terms|.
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

const KEEP_THRESHOLD = 0.4
const REVISE_THRESHOLD = 0.15
const PERCENT = 100
const RATIONALE_PREVIEW_CHARS = 300

/**
 * Deterministic verdict based on retrieval overlap.
 * Thresholds: >= 0.4 keep, >= 0.15 revise, else reject.
 */
export function deterministicVerdict(
  hitCount: number,
  overlapScore: number,
): { verdict: VerifyVerdict; rationale: string } {
  if (hitCount === 0) {
    return {
      verdict: reject,
      rationale: "No vault pages matched the query — answer cannot be verified.",
    }
  }
  const coverage = `${Math.round(overlapScore * PERCENT)}% of answer terms found in vault context`
  if (overlapScore >= KEEP_THRESHOLD) {
    return { verdict: keep, rationale: `Good coverage: ${coverage}.` }
  }
  if (overlapScore >= REVISE_THRESHOLD) {
    return {
      verdict: revise,
      rationale: `Partial coverage: ${coverage} — consider revising unsupported claims.`,
    }
  }
  return { verdict: reject, rationale: `Low coverage: ${coverage} — answer appears unsupported.` }
}

function parseJsonVerdict(raw: string): { verdict: VerifyVerdict; rationale: string } | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/)
    if (!match) return null
    const parsed = JSON.parse(match[0])
    const verdict = VerifyVerdictSchema.safeParse(parsed.verdict)
    return verdict.success
      ? { verdict: verdict.data, rationale: String(parsed.rationale ?? "") }
      : null
  } catch {
    return null
  }
}

function parseJudgeResponse(raw: string): { verdict: VerifyVerdict; rationale: string } {
  const structured = parseJsonVerdict(raw)
  if (structured) return structured
  const lower = raw.toLowerCase()
  const verdict = [reject, revise].find((candidate) => lower.includes(candidate)) ?? keep
  return { verdict, rationale: raw.slice(0, RATIONALE_PREVIEW_CHARS) }
}

async function judgeWithLlm(llm: LlmPort, question: string, answer: string, context: string) {
  const user = `<question>\n${escapePromptDelimiters(question)}\n</question>\n\n<answer>\n${escapePromptDelimiters(answer)}\n</answer>\n\n<vault-context>\n${escapePromptDelimiters(context) || "(no matching vault pages)"}\n</vault-context>`
  const raw = await llm.completeText({ role: "verify", system: DEFAULT_VERIFY_PROMPT, user })
  return parseJudgeResponse(raw)
}

async function reachVerdict(
  llm: LlmPort | undefined,
  payload: { question: string; answer: string },
  context: string,
  fallback: () => { verdict: VerifyVerdict; rationale: string },
): Promise<{ verdict: VerifyVerdict; rationale: string }> {
  try {
    if (!llm) return fallback()
    return await judgeWithLlm(llm, payload.question, payload.answer, context)
  } catch {
    const { verdict, rationale } = fallback()
    return { verdict, rationale: `[LLM unavailable, deterministic fallback] ${rationale}` }
  }
}

export async function verifyAnswer(
  input: VerifyAnswerInput,
  ports: {
    vaultPath: string
    config?: unknown
    repoRoot?: string
    retrieval: RetrievalPort
    llm?: LlmPort
  },
): Promise<VerifyAnswerOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const { hits, context } = await searchContext(ports, input.payload.question)

  const answerTerms = extractTerms(input.payload.answer)
  const contextTerms = extractTerms(context)
  const overlapScore = computeOverlap(answerTerms, contextTerms)

  const { verdict, rationale } = await reachVerdict(ports.llm, input.payload, context, () =>
    deterministicVerdict(hits.length, overlapScore),
  )

  return okResponse(input, start, { verdict, rationale, hitCount: hits.length, overlapScore })
}
