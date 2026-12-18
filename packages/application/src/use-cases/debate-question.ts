import {
  DebatePayloadSchema,
  DebatePositionSchema,
  ServiceInputSchema,
  ServiceOutputSchema,
} from "@alexander-llm/contracts"
import { escapePromptDelimiters } from "@alexander-llm/domain"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { z } from "zod"
import { assertActor } from "../policy"
import type { LlmPort, RetrievalPort } from "../ports"
import { errorResponse, okResponse } from "../respond"
import { searchContext, toHitSummary } from "./search-context"

export const DebateQuestionInputSchema = ServiceInputSchema(DebatePayloadSchema)
export const DebateQuestionOutputSchema = ServiceOutputSchema(
  z.object({
    question: z.string(),
    positions: z.array(DebatePositionSchema),
    synthesis: z.string(),
    hits: z.array(
      z.object({
        vaultPath: z.string(),
        title: z.string(),
        snippet: z.string(),
      }),
    ),
  }),
)

export type DebateQuestionInput = z.infer<typeof DebateQuestionInputSchema>
export type DebateQuestionOutput = z.infer<typeof DebateQuestionOutputSchema>

const DEBATE_SYSTEM_PROMPT = `You are a structured debate analyst. Given a question and vault context, produce exactly two positions (pro and con) and a synthesis. Respond in JSON matching this schema:
{
  "pro": { "summary": "...", "evidence": ["page path or quote", ...] },
  "con": { "summary": "...", "evidence": ["page path or quote", ...] },
  "synthesis": "..."
}
Use only the provided context. If context is insufficient, note that in the synthesis.`

const EVIDENCE_PER_STANCE = 3

type Hit = ReturnType<typeof toHitSummary>

/** Splits the top hits into pro and con reading lists when no LLM is configured. */
function offlineDebate(question: string, hits: Hit[]) {
  const found = hits.length > 0
  return {
    question,
    positions: [
      {
        stance: "pro" as const,
        summary: found
          ? `Vault evidence supports this topic. ${hits.length} relevant page(s) found.`
          : "No vault pages found to support a position.",
        evidence: hits.slice(0, EVIDENCE_PER_STANCE).map((h) => h.vaultPath),
      },
      {
        stance: "con" as const,
        summary: found
          ? "Counterpoints or limitations may exist; further evidence needed."
          : "No vault pages found to counter this position.",
        evidence: hits
          .slice(EVIDENCE_PER_STANCE, EVIDENCE_PER_STANCE + EVIDENCE_PER_STANCE)
          .map((h) => h.vaultPath),
      },
    ],
    synthesis: found
      ? `Offline mode: ${hits.length} page(s) matched. Review the listed pages for pro/con arguments.`
      : "No LLM configured and no vault pages matched. Ingest relevant sources first.",
    hits,
  }
}

async function llmDebate(llm: LlmPort, question: string, context: string, hits: Hit[]) {
  const user = `<question>\n${escapePromptDelimiters(question)}\n</question>\n\n<vault-context>\n${escapePromptDelimiters(context) || "(no matching pages)"}\n</vault-context>`
  const raw = await llm.completeText({ role: "debate", system: DEBATE_SYSTEM_PROMPT, user })

  const parsed = JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? raw) as {
    pro: { summary: string; evidence: string[] }
    con: { summary: string; evidence: string[] }
    synthesis: string
  }

  return {
    question,
    positions: [
      { stance: "pro" as const, summary: parsed.pro.summary, evidence: parsed.pro.evidence },
      { stance: "con" as const, summary: parsed.con.summary, evidence: parsed.con.evidence },
    ],
    synthesis: parsed.synthesis,
    hits,
  }
}

export async function debateQuestion(
  input: DebateQuestionInput,
  ports: {
    vaultPath: string
    retrieval: RetrievalPort
    llm?: LlmPort
  },
): Promise<DebateQuestionOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const { question } = input.payload
  const { hits, context } = await searchContext(ports, question)
  const summaries = hits.map(toHitSummary)

  if (!ports.llm) return okResponse(input, start, offlineDebate(question, summaries))

  try {
    return okResponse(input, start, await llmDebate(ports.llm, question, context, summaries))
  } catch (e) {
    const message = `Debate failed: ${String(e)}`
    const error = createError(ErrorCodes.COMPILE_FAILED, ErrorKinds.infra, message, {}, e)
    return errorResponse(input, start, error)
  }
}
