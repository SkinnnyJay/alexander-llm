import { z } from "zod"

/** Shared search payload (CLI / MCP / application). */
export const SearchKnowledgePayloadSchema = z.object({
  query: z.string().min(1),
  limit: z.number().int().positive().max(50).optional(),
})

export type SearchKnowledgePayload = z.infer<typeof SearchKnowledgePayloadSchema>

/** Web `GET /api/search?q=` query string. */
export const SearchHttpQuerySchema = z.object({
  q: z.string().min(1),
})
