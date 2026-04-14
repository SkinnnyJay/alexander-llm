import { z } from "zod"
import { randomUUID } from "crypto"
import { createHash } from "crypto"
import { ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import type { VaultPort } from "../ports"
import { assertActor } from "../policy"
import { searchVault, readSnippetsForHits } from "@alexander-llm/retrieval"
import type { CompendiumConfig } from "@alexander-llm/config"
import {
  getPromptPath,
  loadPromptFile,
  parseEnv,
  resolveLlmProvider,
} from "@alexander-llm/config"
import { completeText } from "@alexander-llm/providers"
import { createError } from "@alexander-llm/errors"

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

function buildFm(fields: Record<string, unknown>): string {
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

export async function answerQuestion(
  input: AnswerQuestionInput,
  ports: {
    vaultPath: string
    vault: VaultPort
    config: CompendiumConfig
    repoRoot: string
  },
): Promise<AnswerQuestionOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const hits = await searchVault(ports.vaultPath, input.payload.question, 10)
  const context = await readSnippetsForHits(ports.vaultPath, hits, 8000)

  let answer: string
  try {
    const env = parseEnv()
    if (resolveLlmProvider(env)) {
      const path = getPromptPath("answer", ports.config, ports.repoRoot)
      const system = loadPromptFile(path, DEFAULT_ANSWER_PROMPT)
      const user = `Question: ${input.payload.question}\n\nVault context:\n\n${context || "(no matching wiki pages)"}\n`
      answer = await completeText({
        role: "answer",
        system,
        user,
        config: ports.config,
      })
    } else {
      answer =
        hits.length === 0
          ? "No LLM keys configured and no wiki pages matched this query."
          : [
              "No LLM keys configured. Matching pages:",
              ...hits.map((h) => `- **${h.title}** (\`${h.vaultPath}\`): ${h.snippet}`),
            ].join("\n")
    }
  } catch (e) {
    return {
      ok: false,
      error: createError("COMPILE_FAILED", "infra", `Answer failed: ${String(e)}`, {}, e),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  let synthesisPath: string | undefined
  let synthesisCommitHash: string | undefined

  if (input.payload.writeSynthesis) {
    const pageId =
      "syn_" + createHash("sha256").update(input.payload.question).digest("hex").slice(0, 12)
    const vaultPath = `wiki/syntheses/${pageId}.md`
    const title = input.payload.synthesisTitle ?? `Q: ${input.payload.question.slice(0, 72)}`
    const now = new Date().toISOString()
    const body = `${buildFm({
      id: pageId,
      kind: "synthesis",
      title,
      status: "draft",
      sourceIds: [],
      claimIds: [],
      backlinks: hits.map((h) => h.vaultPath),
      version: 1,
      createdAt: now,
      updatedAt: now,
    })}\n\n# ${title}\n\n${answer}\n`
    const wr = await ports.vault.writePage({
      requestId: randomUUID(),
      requestedAt: now,
      actor: input.actor,
      payload: {
        pageId,
        pageKind: "synthesis",
        vaultPath,
        content: body,
        message: `answer.synthesis(${pageId}): ${title}`,
        branch: "main",
      },
    })
    if (wr.ok) {
      synthesisPath = vaultPath
      synthesisCommitHash = wr.data.commitHash
      await ports.vault.appendJournal({
        requestId: randomUUID(),
        requestedAt: now,
        actor: input.actor,
        payload: {
          entries: [
            {
              eventId: randomUUID(),
              eventKind: "answer.synthesis",
              entityId: pageId,
              occurredAt: input.requestedAt,
              committedAt: now,
              commitHash: wr.data.commitHash,
              summary: `Synthesis page for question`,
              meta: { question: input.payload.question.slice(0, 200) },
            },
          ],
        },
      })
    }
  }

  return {
    ok: true,
    data: {
      answer,
      hits: hits.map((h) => ({ vaultPath: h.vaultPath, title: h.title, snippet: h.snippet })),
      synthesisPath,
      synthesisCommitHash,
    },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
