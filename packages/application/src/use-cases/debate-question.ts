import { z } from "zod"
import { ServiceInputSchema, ServiceOutputSchema, DebatePayloadSchema, DebatePositionSchema } from "@alexander-llm/contracts"
import { assertActor } from "../policy"
import { createError } from "@alexander-llm/errors"
import type { RetrievalPort, LlmPort } from "../ports"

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

export async function debateQuestion(
  input: DebateQuestionInput,
  ports: {
    vaultPath: string
    retrieval?: RetrievalPort
    llm?: LlmPort
  },
): Promise<DebateQuestionOutput> {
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

  const hitsMapped = hits.map((h) => ({ vaultPath: h.vaultPath, title: h.title, snippet: h.snippet }))

  if (!ports.llm) {
    const proEvidence = hitsMapped.slice(0, 3).map((h) => h.vaultPath)
    const conEvidence = hitsMapped.slice(3, 6).map((h) => h.vaultPath)

    return {
      ok: true,
      data: {
        question: input.payload.question,
        positions: [
          {
            stance: "pro",
            summary: hits.length > 0
              ? `Vault evidence supports this topic. ${hits.length} relevant page(s) found.`
              : "No vault pages found to support a position.",
            evidence: proEvidence,
          },
          {
            stance: "con",
            summary: hits.length > 0
              ? "Counterpoints or limitations may exist; further evidence needed."
              : "No vault pages found to counter this position.",
            evidence: conEvidence,
          },
        ],
        synthesis: hits.length > 0
          ? `Offline mode: ${hits.length} page(s) matched. Review the listed pages for pro/con arguments.`
          : "No LLM configured and no vault pages matched. Ingest relevant sources first.",
        hits: hitsMapped,
      },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  try {
    const user = `<question>\n${input.payload.question}\n</question>\n\n<vault-context>\n${context || "(no matching pages)"}\n</vault-context>`
    const raw = await ports.llm.completeText({ role: "debate", system: DEBATE_SYSTEM_PROMPT, user })

    const parsed = JSON.parse(raw) as {
      pro: { summary: string; evidence: string[] }
      con: { summary: string; evidence: string[] }
      synthesis: string
    }

    return {
      ok: true,
      data: {
        question: input.payload.question,
        positions: [
          { stance: "pro", summary: parsed.pro.summary, evidence: parsed.pro.evidence },
          { stance: "con", summary: parsed.con.summary, evidence: parsed.con.evidence },
        ],
        synthesis: parsed.synthesis,
        hits: hitsMapped,
      },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  } catch (e) {
    return {
      ok: false,
      error: createError("COMPILE_FAILED", "infra", `Debate failed: ${String(e)}`, {}, e),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }
}
