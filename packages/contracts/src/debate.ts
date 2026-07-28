import { z } from "zod"

export const DebatePayloadSchema = z.object({
  question: z.string().min(1),
})

export type DebatePayload = z.infer<typeof DebatePayloadSchema>

export const DebatePositionSchema = z.object({
  stance: z.enum(["pro", "con"]),
  summary: z.string(),
  evidence: z.array(z.string()),
})

export type DebatePosition = z.infer<typeof DebatePositionSchema>
