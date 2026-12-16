import { randomUUID } from "node:crypto"
import type { VaultPort } from "@alexander-llm/application"
import type { ServiceOutput } from "@alexander-llm/contracts"
import { buildFrontmatter, buildPageVaultPath, generatePageId } from "@alexander-llm/domain"
import { createError } from "@alexander-llm/errors"
import { type CompileContext, compile } from "./compilers/index"

export interface CompileInput {
  requestId: string
  requestedAt: string
  actor: "cli" | "mcp" | "web" | "worker" | "agent"
  payload: {
    sourceId: string
    pageKind: "entity" | "concept" | "synthesis" | "notebook" | "run"
    branch: string
  }
}

export interface CompileData {
  pageId: string
  title: string
  vaultPath: string
  commitHash: string
  claimIds: string[]
  /** Always empty: cross-page linking is not implemented. */
  backlinks: string[]
  indexUpdated: boolean
  logUpdated: boolean
  mode: "llm" | "passthrough"
}

const INDEX_VAULT_PATH = "system/index.md"

export class Processing {
  constructor(
    private readonly vault: VaultPort,
    private readonly compileCtx?: CompileContext,
  ) {}

  async compilePage(input: CompileInput): Promise<ServiceOutput<CompileData>> {
    const start = Date.now()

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

    let compiled: Awaited<ReturnType<typeof compile>>
    try {
      compiled = await compile(
        input.payload.pageKind,
        readResult.data.content,
        input.payload.sourceId,
        this.compileCtx,
      )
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
      vaultPath,
      status: "compiled",
      compileMode: compiled.mode,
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

    let indexUpdated = false
    const indexResult = await this.upsertIndexRow(
      input.actor,
      input.payload.branch,
      pageId,
      compiled.title,
      vaultPath,
    )
    if (indexResult.ok && indexResult.data.updated) {
      indexUpdated = true
    }

    const journalResult = await this.vault.appendJournal({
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
            meta: {
              sourceId: input.payload.sourceId,
              claimCount: compiled.claimIds.length,
              compileMode: compiled.mode,
            },
          },
        ],
      },
    })

    return {
      ok: true,
      data: {
        pageId,
        title: compiled.title,
        vaultPath,
        commitHash: writeResult.data.commitHash,
        claimIds: compiled.claimIds,
        backlinks: [],
        indexUpdated,
        logUpdated: journalResult.ok,
        mode: compiled.mode,
      },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  private async upsertIndexRow(
    actor: CompileInput["actor"],
    branch: string,
    pageId: string,
    title: string,
    vaultPath: string,
  ): Promise<ServiceOutput<{ updated: boolean }>> {
    const read = await this.vault.readPage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor,
      payload: { pageId: "index", vaultPath: INDEX_VAULT_PATH },
    })

    const row = `| [[${pageId}]] ${title} | \`${vaultPath}\` |`
    let content: string
    if (!read.ok) {
      content = ["# Index", "", "| Page | Path |", "|------|------|", row, ""].join("\n")
    } else {
      if (read.data.content.includes(`[[${pageId}]]`)) {
        return {
          ok: true,
          data: { updated: false },
          requestId: randomUUID(),
          respondedAt: new Date().toISOString(),
          durationMs: 0,
        }
      }
      content = `${read.data.content.trimEnd()}\n${row}\n`
    }

    const wr = await this.vault.writePage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor,
      payload: {
        pageId: "index",
        pageKind: "notebook",
        vaultPath: INDEX_VAULT_PATH,
        content,
        message: `system: index + ${pageId}`,
        branch,
      },
    })
    if (!wr.ok) {
      return {
        ok: false,
        error: wr.error,
        requestId: randomUUID(),
        respondedAt: new Date().toISOString(),
        durationMs: 0,
      }
    }
    return {
      ok: true,
      data: { updated: true },
      requestId: randomUUID(),
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }

  // Not implemented; always returns an error
  async verifyPage(
    _input: unknown,
  ): Promise<ServiceOutput<{ passed: boolean; failures: unknown[] }>> {
    return {
      ok: false,
      error: createError("NOT_IMPLEMENTED", "infra", "verifyPage is not implemented"),
      requestId: randomUUID(),
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }
}
