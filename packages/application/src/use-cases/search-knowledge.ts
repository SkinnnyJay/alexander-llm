import {
  SearchKnowledgePayloadSchema,
  ServiceInputSchema,
  ServiceOutputSchema,
} from "@alexander-llm/contracts"
import { z } from "zod"
import { assertActor } from "../policy"
import type { RetrievalPort } from "../ports"
import { okResponse } from "../respond"
import { toHitSummary } from "./search-context"

const DEFAULT_SEARCH_LIMIT = 12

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
  ports: { vaultPath: string; retrieval: RetrievalPort },
): Promise<SearchKnowledgeOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const limit = input.payload.limit ?? DEFAULT_SEARCH_LIMIT
  const hits = await ports.retrieval.search(ports.vaultPath, input.payload.query, limit)

  return okResponse(input, start, {
    hits: hits.map(toHitSummary),
  })
}
