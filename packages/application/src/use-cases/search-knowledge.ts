import { z } from "zod"
import { ServiceInputSchema, ServiceOutputSchema, SearchKnowledgePayloadSchema } from "@alexander-llm/contracts"
import { assertActor } from "../policy"
import type { RetrievalPort } from "../ports"

export const SearchKnowledgeInputSchema = ServiceInputSchema(SearchKnowledgePayloadSchema)
export const SearchKnowledgeOutputSchema = ServiceOutputSchema(
  z.object({
    hits: z.array(
      z.object({
        vaultPath: z.string(),
        title: z.string(),
        snippet: z.string(),
      }),
    ),
  }),
)

export type SearchKnowledgeInput = z.infer<typeof SearchKnowledgeInputSchema>
export type SearchKnowledgeOutput = z.infer<typeof SearchKnowledgeOutputSchema>

export async function searchKnowledge(
  input: SearchKnowledgeInput,
  ports: { vaultPath: string; retrieval?: RetrievalPort },
): Promise<SearchKnowledgeOutput> {
  const start = Date.now()
  assertActor(input.actor)

  let hits: Array<{ vaultPath: string; title: string; snippet: string; score: number }>
  if (ports.retrieval) {
    hits = await ports.retrieval.search(ports.vaultPath, input.payload.query, input.payload.limit ?? 12)
  } else {
    const { searchVault } = await import("@alexander-llm/retrieval")
    hits = await searchVault(ports.vaultPath, input.payload.query, input.payload.limit ?? 12)
  }

  return {
    ok: true,
    data: {
      hits: hits.map((h) => ({ vaultPath: h.vaultPath, title: h.title, snippet: h.snippet })),
    },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
