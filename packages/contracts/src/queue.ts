import { z } from "zod"

export const JobMessageSchema = <T extends z.ZodTypeAny>(payload: T) =>
  z.object({
    jobId: z.string().uuid(),
    queue: z.string(),
    schemaVersion: z.number().int().default(1),
    enqueuedAt: z.string().datetime(),
    startedAt: z.string().datetime().optional(),
    completedAt: z.string().datetime().optional(),
    actor: z.enum(["cli", "mcp", "web", "worker", "agent"]),
    payload,
  })

export const IngestJobPayloadSchema = z.object({
  uri: z.string(),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
  ingestProfile: z.string().optional(),
  cwd: z.string().optional(),
})

export const CompileJobPayloadSchema = z.object({
  sourceId: z.string(),
  pageKind: z.enum(["entity", "concept", "synthesis", "notebook", "run"]).default("concept"),
  branch: z.string().default("main"),
  force: z.boolean().default(false),
})

export const IngestJobMessageSchema = JobMessageSchema(IngestJobPayloadSchema)
export const CompileJobMessageSchema = JobMessageSchema(CompileJobPayloadSchema)

export type IngestJobMessage = z.infer<typeof IngestJobMessageSchema>
export type CompileJobMessage = z.infer<typeof CompileJobMessageSchema>
