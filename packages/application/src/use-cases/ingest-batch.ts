import { readdirSync, statSync } from "node:fs"
import { join, resolve } from "node:path"

const MAX_BATCH_DEPTH = 12

function collectBatchFiles(
  dir: string,
  exts: string[],
  maxDepth: number,
  onPath: (path: string) => boolean,
  depth = 0,
): string[] {
  if (depth > maxDepth) return []
  const out: string[] = []
  let entries: string[]
  try {
    entries = readdirSync(dir)
  } catch {
    return []
  }
  for (const name of entries) {
    if (name === "." || name === "..") continue
    const full = join(dir, name)
    let st
    try {
      st = statSync(full)
    } catch {
      continue
    }
    if (st.isDirectory()) {
      if (onPath(full)) out.push(...collectBatchFiles(full, exts, maxDepth, onPath, depth + 1))
      continue
    }
    if (!st.isFile()) continue
    const lower = name.toLowerCase()
    if (!exts.some((ext) => lower.endsWith(ext))) continue
    if (onPath(full)) out.push(full)
  }
  return out
}

import { randomUUID } from "node:crypto"
import { type Actor, ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import { createError } from "@alexander-llm/errors"
import { z } from "zod"
import { assertActor } from "../policy"
import type { IntakePort, VaultPort } from "../ports"
import { ingestSource } from "./ingest-source"

export const INBOX_MANIFEST_PATH = "system/inbox-manifest.json"
export const INBOX_MANIFEST_PAGE_ID = "sys_inbox_manifest"

export const InboxManifestSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string(),
  entries: z.record(
    z.string(),
    z.object({
      status: z.enum(["done", "error", "skipped"]),
      sourceId: z.string().optional(),
      message: z.string().optional(),
      updatedAt: z.string(),
      batchRequestId: z.string().optional(),
    }),
  ),
})

export type InboxManifest = z.infer<typeof InboxManifestSchema>

function defaultManifest(): InboxManifest {
  return { version: 1, updatedAt: new Date().toISOString(), entries: {} }
}

function parseManifest(raw: string): InboxManifest {
  const j = JSON.parse(raw) as unknown
  const p = InboxManifestSchema.safeParse(j)
  return p.success ? p.data : defaultManifest()
}

/** Parse inbox manifest JSON; invalid or empty input yields a fresh default manifest. */
export function parseInboxManifestContent(raw: string): InboxManifest {
  try {
    return parseManifest(raw)
  } catch {
    return defaultManifest()
  }
}

async function persistInboxManifest(
  vault: VaultPort,
  actor: Actor,
  manifest: InboxManifest,
): Promise<void> {
  manifest.updatedAt = new Date().toISOString()
  const body = JSON.stringify(manifest, null, 2)
  const wr = await vault.writePage({
    requestId: randomUUID(),
    requestedAt: manifest.updatedAt,
    actor,
    payload: {
      pageId: INBOX_MANIFEST_PAGE_ID,
      pageKind: "notebook",
      vaultPath: INBOX_MANIFEST_PATH,
      content: body,
      message: "system: inbox manifest",
      branch: "main",
    },
  })
  if (!wr.ok) {
    throw new Error(wr.error.message)
  }
}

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

/** Optional progress callbacks for long-running batch ingest (e.g. CLI). */
export type IngestBatchHooks = {
  onStart?: (info: { directory: string; fileCount: number; extensions: string[] }) => void
  onFileStart?: (info: { file: string; index: number; total: number }) => void
  onFileComplete?: (info: {
    file: string
    index: number
    total: number
    outcome: "processed" | "skipped" | "error"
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

function defaultExtensions(): string[] {
  return [
    ".pdf",
    ".md",
    ".html",
    ".htm",
    ".txt",
    ".epub",
    ".docx",
    ".pptx",
    ".ppt",
    ".xlsx",
    ".xls",
  ]
}

export async function ingestBatch(
  input: IngestBatchInput,
  ports: { vault: VaultPort; intake: IntakePort },
  hooks?: IngestBatchHooks,
  options?: IngestBatchOptions,
): Promise<IngestBatchOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const dir = input.payload.directory
  const exts = input.payload.extensions ?? defaultExtensions()
  const errors: { file: string; message: string }[] = []
  const sourceIds: string[] = []
  let processed = 0
  let skipped = 0

  let manifest = defaultManifest()
  const existing = await ports.vault.readPage({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor: input.actor,
    payload: { pageId: INBOX_MANIFEST_PAGE_ID, vaultPath: INBOX_MANIFEST_PATH },
  })
  if (existing.ok) {
    try {
      manifest = parseManifest(existing.data.content)
    } catch {
      manifest = defaultManifest()
    }
  }

  const onPath = (path: string): boolean => {
    if (options?.isPathAllowed?.(path) === false) {
      errors.push({ file: path, message: "Skipped: resolves outside the allowed sandbox" })
      return false
    }
    return true
  }

  // Absolute, so that each file is read from the path that was listed and checked.
  const root = resolve(dir)
  let files: string[]
  try {
    files = collectBatchFiles(root, exts, MAX_BATCH_DEPTH, onPath)
  } catch (e) {
    return {
      ok: false,
      error: createError(
        "INTAKE_FETCH_FAILED",
        "infra",
        `Cannot read batch directory: ${String(e)}`,
        {},
        e,
      ),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  hooks?.onStart?.({ directory: dir, fileCount: files.length, extensions: exts })

  const total = files.length
  for (let i = 0; i < files.length; i++) {
    const full = files[i]!
    const index = i + 1
    hooks?.onFileStart?.({ file: full, index, total })
    // Earlier files can take a long time, so the listing-time check may be stale.
    if (!onPath(full)) {
      hooks?.onFileComplete?.({
        file: full,
        index,
        total,
        outcome: "error",
        message: "outside the sandbox",
      })
      continue
    }
    const r = await ingestSource(
      {
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: input.actor,
        payload: {
          uri: full,
          priority: "normal",
          ingestProfile: "file",
          cwd: root,
        },
      },
      ports,
    )
    if (!r.ok) {
      errors.push({ file: full, message: r.error.message })
      manifest.entries[full] = {
        status: "error",
        message: r.error.message,
        updatedAt: new Date().toISOString(),
        batchRequestId: input.requestId,
      }
      hooks?.onFileComplete?.({
        file: full,
        index,
        total,
        outcome: "error",
        message: r.error.message,
      })
      continue
    }
    sourceIds.push(r.data.sourceId)
    if (r.data.isDuplicate) {
      skipped += 1
      manifest.entries[full] = {
        status: "skipped",
        sourceId: r.data.sourceId,
        updatedAt: new Date().toISOString(),
        batchRequestId: input.requestId,
      }
      hooks?.onFileComplete?.({
        file: full,
        index,
        total,
        outcome: "skipped",
        sourceId: r.data.sourceId,
      })
    } else {
      processed += 1
      manifest.entries[full] = {
        status: "done",
        sourceId: r.data.sourceId,
        updatedAt: new Date().toISOString(),
        batchRequestId: input.requestId,
      }
      hooks?.onFileComplete?.({
        file: full,
        index,
        total,
        outcome: "processed",
        sourceId: r.data.sourceId,
      })
    }
  }

  hooks?.onPersistManifest?.()
  try {
    await persistInboxManifest(ports.vault, input.actor, manifest)
  } catch {
    /* manifest is best-effort; batch ingest still succeeded */
  }

  return {
    ok: true,
    data: { processed, skipped, errors, sourceIds },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
