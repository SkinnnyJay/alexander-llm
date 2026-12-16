import { randomUUID } from "node:crypto"
import { resolve } from "node:path"
import {
  IngestProfileSchema,
  PrioritySchema,
  ServiceInputSchema,
  ServiceOutputSchema,
} from "@alexander-llm/contracts"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { z } from "zod"
import { assertActor } from "../policy"
import type { IntakePort, VaultPort } from "../ports"
import { errorResponse, okResponse } from "../respond"
import { collectBatchFiles } from "./batch-files"
import {
  type InboxManifest,
  InboxStatusSchema,
  loadInboxManifest,
  persistInboxManifest,
} from "./inbox-manifest"
import { ingestSource } from "./ingest-source"

export {
  INBOX_MANIFEST_PAGE_ID,
  INBOX_MANIFEST_PATH,
  type InboxManifest,
  InboxManifestSchema,
  parseInboxManifestContent,
} from "./inbox-manifest"

const IngestBatchPayloadSchema = z.object({
  directory: z.string().min(1),
  extensions: z.array(z.string()).optional(),
})

export const IngestBatchInputSchema = ServiceInputSchema(IngestBatchPayloadSchema)
export const IngestBatchOutputSchema = ServiceOutputSchema(
  z.object({
    processed: z.number(),
    skipped: z.number(),
    errors: z.array(z.object({ file: z.string(), message: z.string() })),
    sourceIds: z.array(z.string()),
  }),
)

export type IngestBatchInput = z.infer<typeof IngestBatchInputSchema>
export type IngestBatchOutput = z.infer<typeof IngestBatchOutputSchema>

const BatchOutcomes = {
  processed: "processed",
  skipped: "skipped",
  error: InboxStatusSchema.enum.error,
} as const

type BatchOutcome = (typeof BatchOutcomes)[keyof typeof BatchOutcomes]

/** Optional progress callbacks for long-running batch ingest (e.g. CLI). */
export type IngestBatchHooks = {
  onStart?: (info: { directory: string; fileCount: number; extensions: string[] }) => void
  onFileStart?: (info: { file: string; index: number; total: number }) => void
  onFileComplete?: (info: {
    file: string
    index: number
    total: number
    outcome: BatchOutcome
    sourceId?: string
    message?: string
  }) => void
  /** Fires immediately before writing `system/inbox-manifest.json`. */
  onPersistManifest?: () => void
}

export type IngestBatchOptions = {
  /**
   * Called for every directory and matching file found, and again for each file just
   * before it is read. A rejected path is skipped and listed in `errors`. It must
   * resolve symlinks itself. A concurrent writer can still swap a file between the
   * last check and the read.
   */
  isPathAllowed?: (path: string) => boolean
}

const DEFAULT_EXTENSIONS = ".pdf .md .html .htm .txt .epub .docx .pptx .ppt .xlsx .xls".split(" ")

type Ports = { vault: VaultPort; intake: IntakePort }

interface Batch {
  input: IngestBatchInput
  ports: Ports
  /** Absolute, so that each file is read from the path that was listed and checked. */
  root: string
  manifest: InboxManifest
  onPath: (path: string) => boolean
  errors: { file: string; message: string }[]
  sourceIds: string[]
  processed: number
  skipped: number
}

type FileResult =
  { outcome: "processed" | "skipped"; sourceId: string } | { outcome: "error"; message: string }

function recordInManifest(batch: Batch, file: string, result: FileResult): void {
  const stamp = { updatedAt: new Date().toISOString(), batchRequestId: batch.input.requestId }
  if (result.outcome === BatchOutcomes.error) {
    batch.manifest.entries[file] = {
      status: InboxStatusSchema.enum.error,
      message: result.message,
      ...stamp,
    }
    return
  }
  const status =
    result.outcome === BatchOutcomes.skipped
      ? InboxStatusSchema.enum.skipped
      : InboxStatusSchema.enum.done
  batch.manifest.entries[file] = { status, sourceId: result.sourceId, ...stamp }
}

async function ingestFile(batch: Batch, file: string): Promise<FileResult> {
  const response = await ingestSource(
    {
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: batch.input.actor,
      payload: {
        uri: file,
        priority: PrioritySchema.enum.normal,
        ingestProfile: IngestProfileSchema.enum.file,
        cwd: batch.root,
      },
    },
    batch.ports,
  )
  if (!response.ok) {
    batch.errors.push({ file, message: response.error.message })
    return { outcome: BatchOutcomes.error, message: response.error.message }
  }
  const { sourceId, isDuplicate } = response.data
  batch.sourceIds.push(sourceId)
  if (isDuplicate) {
    batch.skipped += 1
    return { outcome: BatchOutcomes.skipped, sourceId }
  }
  batch.processed += 1
  return { outcome: BatchOutcomes.processed, sourceId }
}

async function ingestFiles(
  batch: Batch,
  files: string[],
  hooks: IngestBatchHooks | undefined,
): Promise<void> {
  const total = files.length
  for (const [position, file] of files.entries()) {
    const progress = { file, index: position + 1, total }
    hooks?.onFileStart?.(progress)
    // Earlier files can take a long time, so the listing-time check may be stale.
    if (!batch.onPath(file)) {
      const message = "outside the sandbox"
      hooks?.onFileComplete?.({ ...progress, outcome: BatchOutcomes.error, message })
      continue
    }
    const result = await ingestFile(batch, file)
    recordInManifest(batch, file, result)
    hooks?.onFileComplete?.({ ...progress, ...result })
  }
}

async function createBatch(
  input: IngestBatchInput,
  ports: Ports,
  options: IngestBatchOptions | undefined,
): Promise<Batch> {
  const errors: Batch["errors"] = []
  const onPath = (path: string): boolean => {
    if (options?.isPathAllowed?.(path) === false) {
      errors.push({ file: path, message: "Skipped: resolves outside the allowed sandbox" })
      return false
    }
    return true
  }
  return {
    input,
    ports,
    root: resolve(input.payload.directory),
    manifest: await loadInboxManifest(ports.vault, input.actor),
    onPath,
    errors,
    sourceIds: [],
    processed: 0,
    skipped: 0,
  }
}

export async function ingestBatch(
  input: IngestBatchInput,
  ports: Ports,
  hooks?: IngestBatchHooks,
  options?: IngestBatchOptions,
): Promise<IngestBatchOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const { directory } = input.payload
  const extensions = input.payload.extensions ?? [...DEFAULT_EXTENSIONS]
  const batch = await createBatch(input, ports, options)

  let files: string[]
  try {
    files = collectBatchFiles(batch.root, { extensions, onPath: batch.onPath })
  } catch (e) {
    const message = `Cannot read batch directory: ${String(e)}`
    const error = createError(ErrorCodes.INTAKE_FETCH_FAILED, ErrorKinds.infra, message, {}, e)
    return errorResponse(input, start, error)
  }

  hooks?.onStart?.({ directory, fileCount: files.length, extensions })
  await ingestFiles(batch, files, hooks)

  hooks?.onPersistManifest?.()
  try {
    await persistInboxManifest(ports.vault, input.actor, batch.manifest)
  } catch {
    /* manifest is best-effort; batch ingest still succeeded */
  }

  const { processed, skipped, errors, sourceIds } = batch
  return okResponse(input, start, { processed, skipped, errors, sourceIds })
}
