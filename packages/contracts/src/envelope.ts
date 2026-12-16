import { AppErrorSchema } from "@alexander-llm/errors"
import { z } from "zod"

export const ActorSchema = z.enum(["cli", "mcp", "web", "worker", "agent"])

export const ServiceInputSchema = <T extends z.ZodTypeAny>(payload: T) =>
  z.object({
    requestId: z.string().uuid(),
    requestedAt: z.string().datetime(),
    actor: ActorSchema,
    traceId: z.string().optional(),
    payload,
  })

export const ServiceOutputSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.discriminatedUnion("ok", [
    z.object({
      ok: z.literal(true),
      data,
      requestId: z.string().uuid(),
      respondedAt: z.string().datetime(),
      durationMs: z.number(),
    }),
    z.object({
      ok: z.literal(false),
      error: AppErrorSchema,
      requestId: z.string().uuid(),
      respondedAt: z.string().datetime(),
      durationMs: z.number(),
    }),
  ])

export type Actor = z.infer<typeof ActorSchema>
