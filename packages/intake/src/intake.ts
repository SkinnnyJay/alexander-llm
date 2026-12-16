import { randomUUID } from "node:crypto"
import { errorResponse, okResponse, type VaultPort } from "@alexander-llm/application"
import { DEFAULT_BRANCH, type ServiceOutput, VaultPageKindSchema } from "@alexander-llm/contracts"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { contentToContentHash, contentToSourceId } from "./helpers/source-id"
import { normalize } from "./normalizers/index"
import type { IngestProfile, NormalizeOptions } from "./normalizers/router"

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

function normalizeOptions(payload: NormalizeInput["payload"]): NormalizeOptions {
  const options: NormalizeOptions = {}
  if (payload.ingestProfile !== undefined) options.profile = payload.ingestProfile
  if (payload.cwd !== undefined) options.cwd = payload.cwd
  return options
}

interface Document {
  content: string
  contentHash: string
  sourceId: string
}

function normalizedData(
  document: Document,
  commitHash: string,
  isDuplicate: boolean,
): NormalizeData {
  const { sourceId, contentHash } = document
  return {
    sourceId,
    contentHash,
    rawPath: `raw/${sourceId}.md`,
    commitHash,
    isDuplicate,
    suggestedPageKind: VaultPageKindSchema.enum.concept,
  }
}

export class Intake {
  private seenHashes = new Set<string>()

  constructor(private readonly vault: VaultPort) {}

  async normalizeSource(input: NormalizeInput): Promise<ServiceOutput<NormalizeData>> {
    const start = Date.now()

    try {
      const content = await normalize(input.payload.uri, normalizeOptions(input.payload))
      const contentHash = contentToContentHash(content)
      const document = { content, contentHash, sourceId: contentToSourceId(content) }
      const isDuplicate = this.seenHashes.has(contentHash)
      this.seenHashes.add(contentHash)

      if (isDuplicate) return okResponse(input, start, normalizedData(document, "", true))

      const written = await this.writeRawDocument(input, document)
      if (!written.ok) return errorResponse(input, start, written.error)

      // Cross-run dedup: vault found the same contentHash in sources.json
      if (written.data.isDuplicate) {
        return okResponse(input, start, normalizedData(document, "", true))
      }

      const { commitHash } = written.data
      await this.journalIntake(input, document, commitHash)
      return okResponse(input, start, normalizedData(document, commitHash, false))
    } catch (err) {
      const code = ErrorCodes.INTAKE_FETCH_FAILED
      const error = createError(code, ErrorKinds.infra, String(err), {}, err)
      return errorResponse(input, start, error)
    }
  }

  private writeRawDocument(input: NormalizeInput, document: Document) {
    const { content, contentHash, sourceId } = document
    const { uri } = input.payload
    return this.vault.writeRaw({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: {
        content,
        contentHash,
        sourceId,
        uri,
        message: `intake.normalize(${sourceId}): ${describeUri(uri)} → markdown`,
        branch: DEFAULT_BRANCH,
      },
    })
  }

  private journalIntake(input: NormalizeInput, document: Document, commitHash: string) {
    const { uri } = input.payload
    return this.vault.appendJournal({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: {
        entries: [
          {
            eventId: randomUUID(),
            eventKind: "intake.normalize",
            entityId: document.sourceId,
            occurredAt: input.requestedAt,
            committedAt: new Date().toISOString(),
            commitHash,
            summary: `Normalized ${uri}`,
            meta: { uri, bytes: document.content.length },
          },
        ],
      },
    })
  }
}
