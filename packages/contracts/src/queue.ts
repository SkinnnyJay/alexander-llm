import { z } from "zod"
import { DEFAULT_BRANCH, PrioritySchema, VaultPageKindSchema } from "./constants"
import { ActorSchema } from "./envelope"

export const JobMessageSchema = <T extends z.ZodTypeAny>(payload: T) =>
  z.object({
    jobId: z.string().uuid(),
    queue: z.string(),
    schemaVersion: z.number().int().default(1),
    enqueuedAt: z.string().datetime(),
    startedAt: z.string().datetime().optional(),
    completedAt: z.string().datetime().optional(),
    actor: ActorSchema,
    payload,
  })

export const IngestJobPayloadSchema = z.object({
  uri: z.string(),
  priority: PrioritySchema.default(PrioritySchema.enum.normal),
  ingestProfile: z.string().optional(),
  cwd: z.string().optional(),
})

export const CompileJobPayloadSchema = z.object({
  sourceId: z.string(),
  pageKind: VaultPageKindSchema.default(VaultPageKindSchema.enum.concept),
  branch: z.string().default(DEFAULT_BRANCH),
})

export const IngestJobMessageSchema = JobMessageSchema(IngestJobPayloadSchema)
export const CompileJobMessageSchema = JobMessageSchema(CompileJobPayloadSchema)

export type IngestJobMessage = z.infer<typeof IngestJobMessageSchema>
export type CompileJobMessage = z.infer<typeof CompileJobMessageSchema>
