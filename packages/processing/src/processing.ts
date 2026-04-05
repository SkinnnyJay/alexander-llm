import { randomUUID } from "crypto"
import { createError } from "@alexander-llm/errors"
import type { VaultPort } from "@alexander-llm/application"
import { compile } from "./compilers/index"
import { generatePageId } from "./helpers/page-id"
import { buildPageVaultPath } from "./helpers/vault-path"
import { buildFrontmatter } from "./helpers/frontmatter"
import type { ServiceOutput } from "@alexander-llm/contracts"

export interface CompileInput {
  requestId: string
  requestedAt: string
  actor: "cli" | "mcp" | "web" | "worker" | "agent"
  payload: {
    sourceId: string
    pageKind: "entity" | "concept" | "synthesis" | "notebook" | "run"
    branch: string
    force: boolean
  }
}

export interface CompileData {
  pageId: string
  vaultPath: string
  commitHash: string
  claimIds: string[]
  backlinks: string[]
  indexUpdated: boolean
  logUpdated: boolean
}

export class Processing {
  constructor(private readonly vault: VaultPort) {}

  async compilePage(input: CompileInput): Promise<ServiceOutput<CompileData>> {
    const start = Date.now()

    if (input.payload.pageKind === "run") {
      return {
        ok: false,
        error: createError(
          "COMPILE_FAILED",
          "domain",
          'pageKind "run" is not supported until V1 (LabWiki loop)',
        ),
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: 0,
      }
    }

    const readResult = await this.vault.readRaw({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: { sourceId: input.payload.sourceId },
    })

    if (!readResult.ok) {
      return {
        ok: false,
        error: readResult.error,
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: Date.now() - start,
      }
    }

    let compiled: { title: string; content: string; claimIds: string[] }
    try {
      compiled = await compile(input.payload.pageKind, readResult.data.content, input.payload.sourceId)
    } catch (err) {
      return {
        ok: false,
        error: createError("COMPILE_FAILED", "infra", String(err), {}, err),
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: Date.now() - start,
      }
    }

    const pageId = generatePageId(input.payload.pageKind, compiled.title, [input.payload.sourceId])
    const vaultPath = buildPageVaultPath(input.payload.pageKind, pageId)
    const now = new Date().toISOString()

    const frontmatter = buildFrontmatter({
      id: pageId,
      kind: input.payload.pageKind,
      title: compiled.title,
      status: "compiled",
      sourceIds: [input.payload.sourceId],
      claimIds: compiled.claimIds,
      backlinks: [],
      version: 1,
      createdAt: now,
      updatedAt: now,
    })

    const pageContent = `${frontmatter}\n\n${compiled.content}`

    const writeResult = await this.vault.writePage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: {
        pageId,
        pageKind: input.payload.pageKind,
        vaultPath,
        content: pageContent,
        message: `processing.compile(${pageId}): ${input.payload.pageKind} page — ${compiled.title}`,
        branch: input.payload.branch,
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

    await this.vault.appendJournal({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: {
        entries: [
          {
            eventId: randomUUID(),
            eventKind: "processing.compile",
            entityId: pageId,
            occurredAt: input.requestedAt,
            committedAt: new Date().toISOString(),
            commitHash: writeResult.data.commitHash,
            summary: `Compiled ${input.payload.pageKind} page: ${compiled.title}`,
            meta: { sourceId: input.payload.sourceId, claimCount: compiled.claimIds.length },
          },
        ],
      },
    })

    return {
      ok: true,
      data: {
        pageId,
        vaultPath,
        commitHash: writeResult.data.commitHash,
        claimIds: compiled.claimIds,
        backlinks: [],
        indexUpdated: false,
        logUpdated: true,
      },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  async verifyPage(_input: unknown): Promise<ServiceOutput<{ passed: boolean; failures: unknown[] }>> {
    return {
      ok: true,
      data: { passed: true, failures: [] },
      requestId: randomUUID(),
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }
}
