import { z } from "zod"

export const JournalEntrySchema = z.object({
  eventId: z.string().uuid(),
  eventKind: z.string(),
  entityId: z.string(),
  occurredAt: z.string().datetime(),
  committedAt: z.string().datetime(),
  commitHash: z.string().optional(),
  summary: z.string(),
  meta: z.record(z.string(), z.unknown()).optional(),
})

export type JournalEntry = z.infer<typeof JournalEntrySchema>
