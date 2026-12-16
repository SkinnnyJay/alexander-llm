import { randomUUID } from "node:crypto"
import type { VaultPort } from "@alexander-llm/application"
import type { ServiceOutput } from "@alexander-llm/contracts"
import { createError } from "@alexander-llm/errors"
import { contentToContentHash, contentToSourceId } from "./helpers/source-id"
import { normalize } from "./normalizers/index"
import type { IngestProfile } from "./normalizers/router"

function describeUri(uri: string): string {
  try {
    return new URL(uri).hostname
  } catch {
    const parts = uri.split(/[/\\]/)
    return parts[parts.length - 1] ?? uri
  }
}

export interface NormalizeInput {
  requestId: string
  requestedAt: string
  actor: "cli" | "mcp" | "web" | "worker" | "agent"
  payload: {
    uri: string
    tags?: string[]
    priority: "high" | "normal" | "low"
    ingestProfile?: IngestProfile | undefined
    cwd?: string | undefined
  }
}

export interface NormalizeData {
  sourceId: string
  contentHash: string
  rawPath: string
  commitHash: string
  isDuplicate: boolean
  suggestedPageKind: "entity" | "concept" | "synthesis" | "notebook"
}

export class Intake {
  private seenHashes = new Set<string>()

  constructor(private readonly vault: VaultPort) {}

  async normalizeSource(input: NormalizeInput): Promise<ServiceOutput<NormalizeData>> {
    const start = Date.now()

    try {
      const normalizeOpts: import("./normalizers/router").NormalizeOptions = {}
      if (input.payload.ingestProfile !== undefined) {
        normalizeOpts.profile = input.payload.ingestProfile
      }
      if (input.payload.cwd !== undefined) {
        normalizeOpts.cwd = input.payload.cwd
      }
      const content = await normalize(input.payload.uri, normalizeOpts)
      const contentHash = contentToContentHash(content)
      const sourceId = contentToSourceId(content)
      const isDuplicate = this.seenHashes.has(contentHash)
      this.seenHashes.add(contentHash)

      const rawPath = `raw/${sourceId}.md`

      if (isDuplicate) {
        return {
          ok: true,
          data: {
            sourceId,
            contentHash,
            rawPath,
            commitHash: "",
            isDuplicate: true,
            suggestedPageKind: "concept",
          },
          requestId: input.requestId,
          respondedAt: new Date().toISOString(),
          durationMs: Date.now() - start,
        }
      }

      const writeResult = await this.vault.writeRaw({
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: input.actor,
        payload: {
          content,
          contentHash,
          sourceId,
          uri: input.payload.uri,
          message: `intake.normalize(${sourceId}): ${describeUri(input.payload.uri)} → markdown`,
          branch: "main",
        },
      })

      if (!writeResult.ok) {
        return {
          ok: false,
          error: writeResult.error,
          requestId: input.requestId,
          respondedAt: new Date().toISOString(),
          durationMs: Date.now() - start,
        }
      }

      // Cross-run dedup: vault found the same contentHash in sources.json
      if (writeResult.data.isDuplicate) {
        this.seenHashes.add(contentHash)
        return {
          ok: true,
          data: {
            sourceId,
            contentHash,
            rawPath,
            commitHash: "",
            isDuplicate: true,
            suggestedPageKind: "concept",
          },
          requestId: input.requestId,
          respondedAt: new Date().toISOString(),
          durationMs: Date.now() - start,
        }
      }

      this.seenHashes.add(contentHash)

      await this.vault.appendJournal({
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: input.actor,
        payload: {
          entries: [
            {
              eventId: randomUUID(),
              eventKind: "intake.normalize",
              entityId: sourceId,
              occurredAt: input.requestedAt,
              committedAt: new Date().toISOString(),
              commitHash: writeResult.data.commitHash,
              summary: `Normalized ${input.payload.uri}`,
              meta: { uri: input.payload.uri, bytes: content.length },
            },
          ],
        },
      })

      return {
        ok: true,
        data: {
          sourceId,
          contentHash,
          rawPath,
          commitHash: writeResult.data.commitHash,
          isDuplicate: false,
          suggestedPageKind: "concept",
        },
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: Date.now() - start,
      }
    } catch (err) {
      return {
        ok: false,
        error: createError("INTAKE_FETCH_FAILED", "infra", String(err), {}, err),
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: Date.now() - start,
      }
    }
  }
}
