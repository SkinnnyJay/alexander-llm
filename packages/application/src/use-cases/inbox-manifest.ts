import { randomUUID } from "node:crypto"
import { type Actor, DEFAULT_BRANCH, VaultPageKindSchema } from "@alexander-llm/contracts"
import { z } from "zod"
import type { VaultPort } from "../ports"

export const INBOX_MANIFEST_PATH = "system/inbox-manifest.json"
export const INBOX_MANIFEST_PAGE_ID = "sys_inbox_manifest"

export const InboxStatusSchema = z.enum(["done", "error", "skipped"])

export const InboxManifestSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string(),
  entries: z.record(
    z.string(),
    z.object({
      status: InboxStatusSchema,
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

/** Parse inbox manifest JSON; invalid or empty input yields a fresh default manifest. */
export function parseInboxManifestContent(raw: string): InboxManifest {
  try {
    const parsed = InboxManifestSchema.safeParse(JSON.parse(raw) as unknown)
    return parsed.success ? parsed.data : defaultManifest()
  } catch {
    return defaultManifest()
  }
}

export async function loadInboxManifest(vault: VaultPort, actor: Actor): Promise<InboxManifest> {
  const existing = await vault.readPage({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor,
    payload: { pageId: INBOX_MANIFEST_PAGE_ID, vaultPath: INBOX_MANIFEST_PATH },
  })
  return existing.ok ? parseInboxManifestContent(existing.data.content) : defaultManifest()
}

export async function persistInboxManifest(
  vault: VaultPort,
  actor: Actor,
  manifest: InboxManifest,
): Promise<void> {
  manifest.updatedAt = new Date().toISOString()
  const written = await vault.writePage({
    requestId: randomUUID(),
    requestedAt: manifest.updatedAt,
    actor,
    payload: {
      pageId: INBOX_MANIFEST_PAGE_ID,
      pageKind: VaultPageKindSchema.enum.notebook,
      vaultPath: INBOX_MANIFEST_PATH,
      content: JSON.stringify(manifest, null, 2),
      message: "system: inbox manifest",
      branch: DEFAULT_BRANCH,
    },
  })
  if (!written.ok) {
    throw new Error(written.error.message)
  }
}
