import { z } from "zod"

const MAX_SEARCH_LIMIT = 50

/** Shared search payload (CLI / MCP / application). */
export const SearchKnowledgePayloadSchema = z.object({
  query: z.string().min(1),
  limit: z.number().int().positive().max(MAX_SEARCH_LIMIT).optional(),
})

export type SearchKnowledgePayload = z.infer<typeof SearchKnowledgePayloadSchema>

/** Web `GET /api/search?q=` query string. */
export const SearchHttpQuerySchema = z.object({
  q: z.string().min(1),
})
