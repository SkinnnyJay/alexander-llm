import { z } from "zod"
import { ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import type { VaultPort, ProcessingPort } from "../ports"
import { assertActor } from "../policy"

const CompilePagePayloadSchema = z.object({
  sourceId: z.string(),
  pageKind: z.enum(["entity", "concept", "synthesis", "notebook", "run"]),
  branch: z.string().default("main"),
  force: z.boolean().default(false),
})

export const CompilePageInputSchema = ServiceInputSchema(CompilePagePayloadSchema)
export const CompilePageOutputSchema = ServiceOutputSchema(
  z.object({
    pageId: z.string(),
    title: z.string(),
    vaultPath: z.string(),
    commitHash: z.string(),
    claimIds: z.array(z.string()),
    backlinks: z.array(z.string()),
    indexUpdated: z.boolean(),
    logUpdated: z.boolean(),
    mode: z.enum(["llm", "passthrough"]),
  }),
)

export type CompilePageInput = z.infer<typeof CompilePageInputSchema>
export type CompilePageOutput = z.infer<typeof CompilePageOutputSchema>

export async function compilePage(
  input: CompilePageInput,
  ports: { vault: VaultPort; processing: ProcessingPort },
): Promise<CompilePageOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const result = await ports.processing.compilePage(input)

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
    data: result.data,
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
