import { z } from "zod"

export const JobMessageSchema = <T extends z.ZodTypeAny>(payload: T) =>
  z.object({
    jobId: z.string().uuid(),
    queue: z.string(),
    enqueuedAt: z.string().datetime(),
    startedAt: z.string().datetime().optional(),
    completedAt: z.string().datetime().optional(),
    actor: z.enum(["cli", "mcp", "web", "worker", "agent"]),
    payload,
  })
