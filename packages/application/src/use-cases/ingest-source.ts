import {
  IngestProfileSchema,
  PrioritySchema,
  ServiceInputSchema,
  ServiceOutputSchema,
} from "@alexander-llm/contracts"
import { z } from "zod"
import { assertActor } from "../policy"
import type { IntakePort, VaultPort } from "../ports"
import { errorResponse, okResponse } from "../respond"

const IngestSourcePayloadSchema = z.object({
  uri: z.string().min(1),
  tags: z.array(z.string()).optional(),
  priority: PrioritySchema.default(PrioritySchema.enum.normal),
  ingestProfile: IngestProfileSchema.optional(),
  cwd: z.string().optional(),
})

export const IngestSourceInputSchema = ServiceInputSchema(IngestSourcePayloadSchema)
export const IngestSourceOutputSchema = ServiceOutputSchema(
  z.object({
    sourceId: z.string(),
    rawPath: z.string(),
    commitHash: z.string(),
    isDuplicate: z.boolean(),
    suggestedPageKind: z.string(),
  }),
)

export type IngestSourceInput = z.infer<typeof IngestSourceInputSchema>
export type IngestSourceOutput = z.infer<typeof IngestSourceOutputSchema>

export async function ingestSource(
  input: IngestSourceInput,
  ports: { vault: VaultPort; intake: IntakePort },
): Promise<IngestSourceOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const result = await ports.intake.normalizeSource(input)

  if (!result.ok) {
    return errorResponse(input, start, result.error)
  }

  return okResponse(input, start, {
    sourceId: result.data.sourceId,
    rawPath: result.data.rawPath,
    commitHash: result.data.commitHash,
    isDuplicate: result.data.isDuplicate,
    suggestedPageKind: result.data.suggestedPageKind,
  })
}
