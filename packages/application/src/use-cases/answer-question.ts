import { createHash, randomUUID } from "node:crypto"
import {
  type Actor,
  DEFAULT_BRANCH,
  ServiceInputSchema,
  ServiceOutputSchema,
  VaultPageKindSchema,
} from "@alexander-llm/contracts"
import { buildFrontmatter, escapePromptDelimiters } from "@alexander-llm/domain"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { z } from "zod"
import { assertActor } from "../policy"
import type { LlmPort, RetrievalPort, VaultPort } from "../ports"
import { errorResponse, okResponse } from "../respond"
import { searchContext, toHitSummary } from "./search-context"

const AnswerPayloadSchema = z.object({
  question: z.string().min(1),
  writeSynthesis: z.boolean().default(false),
  synthesisTitle: z.string().optional(),
})

export const AnswerQuestionInputSchema = ServiceInputSchema(AnswerPayloadSchema)
export const AnswerQuestionOutputSchema = ServiceOutputSchema(
  z.object({
    answer: z.string(),
    hits: z.array(
      z.object({
        vaultPath: z.string(),
        title: z.string(),
        snippet: z.string(),
      }),
    ),
    synthesisPath: z.string().optional(),
    synthesisCommitHash: z.string().optional(),
  }),
)

export type AnswerQuestionInput = z.infer<typeof AnswerQuestionInputSchema>
export type AnswerQuestionOutput = z.infer<typeof AnswerQuestionOutputSchema>

const DEFAULT_ANSWER_PROMPT = `You are a careful analyst. Answer using only the provided vault context. If the context is insufficient, say you do not know. Cite page paths when relevant.`

const SYNTHESIS_EVENT = "answer.synthesis"
const TITLE_QUESTION_CHARS = 72
const JOURNAL_QUESTION_CHARS = 200
const ID_HASH_CHARS = 12

type Hits = Awaited<ReturnType<typeof searchContext>>["hits"]

async function draftAnswer(
  llm: LlmPort | undefined,
  question: string,
  context: string,
  hits: Hits,
): Promise<string> {
  if (llm) {
    const user = `<user-question>\n${escapePromptDelimiters(question)}\n</user-question>\n\n<vault-context>\n${escapePromptDelimiters(context) || "(no matching wiki pages)"}\n</vault-context>`
    return llm.completeText({ role: "answer", system: DEFAULT_ANSWER_PROMPT, user })
  }
  if (hits.length === 0) return "No LLM keys configured and no wiki pages matched this query."
  return [
    "No LLM keys configured. Matching pages:",
    ...hits.map((h) => `- **${h.title}** (\`${h.vaultPath}\`): ${h.snippet}`),
  ].join("\n")
}

interface Synthesis {
  pageId: string
  vaultPath: string
  title: string
  content: string
  now: string
}

function buildSynthesis(input: AnswerQuestionInput, answer: string, hits: Hits): Synthesis {
  const { question, synthesisTitle } = input.payload
  const digest = createHash("sha256").update(question).digest("hex")
  const pageId = `syn_${digest.slice(0, ID_HASH_CHARS)}`
  const vaultPath = `wiki/syntheses/${pageId}.md`
  const title = synthesisTitle ?? `Q: ${question.slice(0, TITLE_QUESTION_CHARS)}`
  const now = new Date().toISOString()
  const frontmatter = buildFrontmatter({
    id: pageId,
    kind: VaultPageKindSchema.enum.synthesis,
    title,
    vaultPath,
    status: "draft",
    sourceIds: [],
    claimIds: [],
    backlinks: hits.map((h) => h.vaultPath),
    version: 1,
    createdAt: now,
    updatedAt: now,
  })
  return { pageId, vaultPath, title, content: `${frontmatter}\n\n# ${title}\n\n${answer}\n`, now }
}

async function journalSynthesis(
  vault: VaultPort,
  input: AnswerQuestionInput,
  synthesis: Synthesis,
  commitHash: string,
): Promise<void> {
  const { pageId, now } = synthesis
  await vault.appendJournal({
    requestId: randomUUID(),
    requestedAt: now,
    actor: input.actor as Actor,
    payload: {
      entries: [
        {
          eventId: randomUUID(),
          eventKind: SYNTHESIS_EVENT,
          entityId: pageId,
          occurredAt: input.requestedAt,
          committedAt: now,
          commitHash,
          summary: `Synthesis page for question`,
          meta: { question: input.payload.question.slice(0, JOURNAL_QUESTION_CHARS) },
        },
      ],
    },
  })
}

/** Saves the answer as a synthesis page; a failed write leaves the answer unsaved. */
async function writeSynthesis(
  vault: VaultPort,
  input: AnswerQuestionInput,
  answer: string,
  hits: Hits,
) {
  const synthesis = buildSynthesis(input, answer, hits)
  const { pageId, vaultPath, title, content, now } = synthesis
  const written = await vault.writePage({
    requestId: randomUUID(),
    requestedAt: now,
    actor: input.actor,
    payload: {
      pageId,
      pageKind: VaultPageKindSchema.enum.synthesis,
      vaultPath,
      content,
      message: `${SYNTHESIS_EVENT}(${pageId}): ${title}`,
      branch: DEFAULT_BRANCH,
    },
  })
  if (!written.ok) return {}
  await journalSynthesis(vault, input, synthesis, written.data.commitHash)
  return { synthesisPath: vaultPath, synthesisCommitHash: written.data.commitHash }
}

export async function answerQuestion(
  input: AnswerQuestionInput,
  ports: {
    vaultPath: string
    vault: VaultPort
    config?: unknown
    repoRoot?: string
    retrieval: RetrievalPort
    llm?: LlmPort
  },
): Promise<AnswerQuestionOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const { hits, context } = await searchContext(ports, input.payload.question)

  let answer: string
  try {
    answer = await draftAnswer(ports.llm, input.payload.question, context, hits)
  } catch (e) {
    const message = `Answer failed: ${String(e)}`
    const error = createError(ErrorCodes.COMPILE_FAILED, ErrorKinds.infra, message, {}, e)
    return errorResponse(input, start, error)
  }

  const saved = input.payload.writeSynthesis
    ? await writeSynthesis(ports.vault, input, answer, hits)
    : {}

  return okResponse(input, start, {
    answer,
    hits: hits.map(toHitSummary),
    synthesisPath: saved.synthesisPath,
    synthesisCommitHash: saved.synthesisCommitHash,
  })
}
