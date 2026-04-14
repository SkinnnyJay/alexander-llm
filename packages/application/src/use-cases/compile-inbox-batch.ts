import { randomUUID } from "crypto"
import { z } from "zod"
import { ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import { createError } from "@alexander-llm/errors"
import type { VaultPort, ProcessingPort } from "../ports"
import { assertActor } from "../policy"
import { compilePage } from "./compile-page"
import {
  INBOX_MANIFEST_PATH,
  INBOX_MANIFEST_PAGE_ID,
  parseInboxManifestContent,
  type InboxManifest,
} from "./ingest-batch"

const PayloadSchema = z.object({
  pageKind: z.enum(["entity", "concept", "synthesis", "notebook", "run"]).default("concept"),
  branch: z.string().default("main"),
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

export type CompileInboxBatchHooks = {
  onSourceStart?: (info: { sourceId: string; index: number; total: number }) => void
  onSourceComplete?: (info: {
    sourceId: string
    index: number
    total: number
    outcome: "ok" | "error"
    message?: string
    pageId?: string
  }) => void
}

function sourceIdsFromManifest(m: InboxManifest, includeSkipped: boolean): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const e of Object.values(m.entries)) {
    if (!e.sourceId || e.status === "error") continue
    if (e.status === "skipped" && !includeSkipped) continue
    if (e.status === "done" || e.status === "skipped") {
      if (!seen.has(e.sourceId)) {
        seen.add(e.sourceId)
        out.push(e.sourceId)
      }
    }
  }
  return out
}

export async function compileInboxBatch(
  input: CompileInboxBatchInput,
  ports: { vault: VaultPort; processing: ProcessingPort },
  hooks?: CompileInboxBatchHooks,
): Promise<CompileInboxBatchOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const read = await ports.vault.readPage({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor: input.actor,
    payload: { pageId: INBOX_MANIFEST_PAGE_ID, vaultPath: INBOX_MANIFEST_PATH },
  })

  if (!read.ok) {
    return {
      ok: false,
      error: createError(
        "VAULT_READ_FAILED",
        "infra",
        `Cannot read inbox manifest at ${INBOX_MANIFEST_PATH}. Run \`compendium ingest inbox\` first, or compile individual sources with \`compendium compile <sourceId>\`.`,
        {},
        read.error,
      ),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  const manifest = parseInboxManifestContent(read.data.content)
  const sourceIds = sourceIdsFromManifest(manifest, input.payload.includeSkipped)
  const total = sourceIds.length
  let compiled = 0
  let failed = 0
  const errors: { sourceId: string; message: string }[] = []

  for (let i = 0; i < sourceIds.length; i++) {
    const sourceId = sourceIds[i]!
    const index = i + 1
    hooks?.onSourceStart?.({ sourceId, index, total })
    const r = await compilePage(
      {
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: input.actor,
        payload: {
          sourceId,
          pageKind: input.payload.pageKind,
          branch: input.payload.branch,
          force: false,
        },
      },
      ports,
    )
    if (!r.ok) {
      failed += 1
      errors.push({ sourceId, message: r.error.message })
      hooks?.onSourceComplete?.({
        sourceId,
        index,
        total,
        outcome: "error",
        message: r.error.message,
      })
    } else {
      compiled += 1
      hooks?.onSourceComplete?.({
        sourceId,
        index,
        total,
        outcome: "ok",
        pageId: r.data.pageId,
      })
    }
  }

  return {
    ok: true,
    data: { total, compiled, failed, errors },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
