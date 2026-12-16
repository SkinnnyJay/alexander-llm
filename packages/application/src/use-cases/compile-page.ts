import {
  DEFAULT_BRANCH,
  ServiceInputSchema,
  ServiceOutputSchema,
  VaultPageKindSchema,
} from "@alexander-llm/contracts"
import { z } from "zod"
import { assertActor } from "../policy"
import type { ProcessingPort, VaultPort } from "../ports"
import { errorResponse, okResponse } from "../respond"

const CompilePagePayloadSchema = z.object({
  sourceId: z.string(),
  pageKind: VaultPageKindSchema,
  branch: z.string().default(DEFAULT_BRANCH),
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
    return errorResponse(input, start, result.error)
  }

  return okResponse(input, start, result.data)
}
