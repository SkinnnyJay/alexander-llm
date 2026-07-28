import { z } from "zod"
import { ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import type { VaultPort, IntakePort } from "../ports"
import { assertActor } from "../policy"
import { IngestProfileSchema } from "@alexander-llm/contracts"
import { createLogger } from "@alexander-llm/logging"

const logger = createLogger("application:ingest-source")

const IngestSourcePayloadSchema = z.object({
  uri: z.string().min(1),
  tags: z.array(z.string()).optional(),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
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

  logger.info({ requestId: input.requestId, uri: input.payload.uri }, "ingest-source start")

  const result = await ports.intake.normalizeSource(input)

  if (!result.ok) {
    return {
      ok: false,
      error: result.error,
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  return {
    ok: true,
    data: {
      sourceId: result.data.sourceId,
      rawPath: result.data.rawPath,
      commitHash: result.data.commitHash,
      isDuplicate: result.data.isDuplicate,
      suggestedPageKind: result.data.suggestedPageKind,
    },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
