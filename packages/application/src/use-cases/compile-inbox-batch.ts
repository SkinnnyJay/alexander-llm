import { randomUUID } from "node:crypto"
import {
  type Actor,
  DEFAULT_BRANCH,
  ServiceInputSchema,
  ServiceOutputSchema,
  VaultPageKindSchema,
} from "@alexander-llm/contracts"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { z } from "zod"
import { assertActor } from "../policy"
import type { ProcessingPort, VaultPort } from "../ports"
import { errorResponse, okResponse } from "../respond"
import { compilePage } from "./compile-page"
import {
  INBOX_MANIFEST_PAGE_ID,
  INBOX_MANIFEST_PATH,
  type InboxManifest,
  InboxStatusSchema,
  parseInboxManifestContent,
} from "./inbox-manifest"

const PayloadSchema = z.object({
  pageKind: VaultPageKindSchema.default(VaultPageKindSchema.enum.concept),
  branch: z.string().default(DEFAULT_BRANCH),
  /** When true (default), include manifest rows with status `skipped` (duplicate ingest) — raw still exists. */
  includeSkipped: z.boolean().default(true),
})

export const CompileInboxBatchInputSchema = ServiceInputSchema(PayloadSchema)
export const CompileInboxBatchOutputSchema = ServiceOutputSchema(
  z.object({
    total: z.number(),
    compiled: z.number(),
    failed: z.number(),
    errors: z.array(z.object({ sourceId: z.string(), message: z.string() })),
  }),
)

export type CompileInboxBatchInput = z.infer<typeof CompileInboxBatchInputSchema>
export type CompileInboxBatchOutput = z.infer<typeof CompileInboxBatchOutputSchema>

const CompileOutcomes = { ok: "ok", error: InboxStatusSchema.enum.error } as const

export type CompileInboxBatchHooks = {
  onSourceStart?: (info: { sourceId: string; index: number; total: number }) => void
  onSourceComplete?: (info: {
    sourceId: string
    index: number
    total: number
    outcome: (typeof CompileOutcomes)[keyof typeof CompileOutcomes]
    message?: string
    pageId?: string
  }) => void
}

function sourceIdsFromManifest(manifest: InboxManifest, includeSkipped: boolean): string[] {
  const { done, skipped } = InboxStatusSchema.enum
  const wanted = new Set<string>(includeSkipped ? [done, skipped] : [done])
  const ids = Object.values(manifest.entries).flatMap((entry) =>
    entry.sourceId && wanted.has(entry.status) ? [entry.sourceId] : [],
  )
  return [...new Set(ids)]
}

type Ports = { vault: VaultPort; processing: ProcessingPort }

function readManifest(vault: VaultPort, actor: Actor) {
  return vault.readPage({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor,
    payload: { pageId: INBOX_MANIFEST_PAGE_ID, vaultPath: INBOX_MANIFEST_PATH },
  })
}

function compileSource(input: CompileInboxBatchInput, ports: Ports, sourceId: string) {
  return compilePage(
    {
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: { sourceId, pageKind: input.payload.pageKind, branch: input.payload.branch },
    },
    ports,
  )
}

async function compileSources(
  input: CompileInboxBatchInput,
  ports: Ports,
  sourceIds: string[],
  hooks: CompileInboxBatchHooks | undefined,
) {
  const total = sourceIds.length
  let compiled = 0
  const errors: { sourceId: string; message: string }[] = []

  for (const [position, sourceId] of sourceIds.entries()) {
    const progress = { sourceId, index: position + 1, total }
    hooks?.onSourceStart?.(progress)
    const result = await compileSource(input, ports, sourceId)
    if (result.ok) {
      compiled += 1
      const { pageId } = result.data
      hooks?.onSourceComplete?.({ ...progress, outcome: CompileOutcomes.ok, pageId })
    } else {
      const { message } = result.error
      errors.push({ sourceId, message })
      hooks?.onSourceComplete?.({ ...progress, outcome: CompileOutcomes.error, message })
    }
  }

  return { total, compiled, failed: errors.length, errors }
}

export async function compileInboxBatch(
  input: CompileInboxBatchInput,
  ports: Ports,
  hooks?: CompileInboxBatchHooks,
): Promise<CompileInboxBatchOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const read = await readManifest(ports.vault, input.actor)
  if (!read.ok) {
    const message = `Cannot read inbox manifest at ${INBOX_MANIFEST_PATH}. Run \`compendium ingest inbox\` first, or compile individual sources with \`compendium compile <sourceId>\`.`
    const error = createError(
      ErrorCodes.VAULT_READ_FAILED,
      ErrorKinds.infra,
      message,
      {},
      read.error,
    )
    return errorResponse(input, start, error)
  }

  const manifest = parseInboxManifestContent(read.data.content)
  const sourceIds = sourceIdsFromManifest(manifest, input.payload.includeSkipped)
  return okResponse(input, start, await compileSources(input, ports, sourceIds, hooks))
}
