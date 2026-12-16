import { randomUUID } from "node:crypto"
import { errorResponse, okResponse, type VaultPort } from "@alexander-llm/application"
import { type ServiceOutput, VaultPageKindSchema } from "@alexander-llm/contracts"
import { buildFrontmatter, buildPageVaultPath, generatePageId } from "@alexander-llm/domain"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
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
const INDEX_PAGE_ID = "index"

type Compiled = Awaited<ReturnType<typeof compile>>

interface CompiledPage {
  compiled: Compiled
  pageId: string
  vaultPath: string
  content: string
}

/** Index bookkeeping reports no duration of its own. */
function indexResponse(updated: boolean) {
  const request = { requestId: randomUUID() }
  return { ...okResponse(request, Date.now(), { updated }), durationMs: 0 }
}

function buildPage(input: CompileInput, compiled: Compiled): CompiledPage {
  const { pageKind, sourceId } = input.payload
  const pageId = generatePageId(pageKind, compiled.title, [sourceId])
  const vaultPath = buildPageVaultPath(pageKind, pageId)
  const now = new Date().toISOString()

  const frontmatter = buildFrontmatter({
    id: pageId,
    kind: pageKind,
    title: compiled.title,
    vaultPath,
    status: "compiled",
    compileMode: compiled.mode,
    sourceIds: [sourceId],
    claimIds: compiled.claimIds,
    backlinks: [],
    version: 1,
    createdAt: now,
    updatedAt: now,
  })

  return { compiled, pageId, vaultPath, content: `${frontmatter}\n\n${compiled.content}` }
}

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
    if (!readResult.ok) return errorResponse(input, start, readResult.error)

    let compiled: Compiled
    try {
      compiled = await compile(
        input.payload.pageKind,
        readResult.data.content,
        input.payload.sourceId,
        this.compileCtx,
      )
    } catch (err) {
      const error = createError(ErrorCodes.COMPILE_FAILED, ErrorKinds.infra, String(err), {}, err)
      return errorResponse(input, start, error)
    }

    const page = buildPage(input, compiled)
    const writeResult = await this.writeCompiledPage(input, page)
    if (!writeResult.ok) return errorResponse(input, start, writeResult.error)

    const { pageId, vaultPath } = page
    const indexResult = await this.upsertIndexRow(input, pageId, compiled.title, vaultPath)
    const { commitHash } = writeResult.data
    const journalResult = await this.journalCompile(input, page, commitHash)

    return okResponse(input, start, {
      pageId,
      title: compiled.title,
      vaultPath,
      commitHash,
      claimIds: compiled.claimIds,
      backlinks: [],
      indexUpdated: indexResult.ok && indexResult.data.updated,
      logUpdated: journalResult.ok,
      mode: compiled.mode,
    })
  }

  private writeCompiledPage(input: CompileInput, page: CompiledPage) {
    const { pageKind, branch } = input.payload
    const { pageId, vaultPath, content, compiled } = page
    return this.vault.writePage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: {
        pageId,
        pageKind,
        vaultPath,
        content,
        message: `processing.compile(${pageId}): ${pageKind} page — ${compiled.title}`,
        branch,
      },
    })
  }

  private journalCompile(input: CompileInput, page: CompiledPage, commitHash: string) {
    const { pageKind, sourceId } = input.payload
    const { pageId, compiled } = page
    return this.vault.appendJournal({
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
            commitHash,
            summary: `Compiled ${pageKind} page: ${compiled.title}`,
            meta: { sourceId, claimCount: compiled.claimIds.length, compileMode: compiled.mode },
          },
        ],
      },
    })
  }

  private async upsertIndexRow(
    input: CompileInput,
    pageId: string,
    title: string,
    vaultPath: string,
  ): Promise<ServiceOutput<{ updated: boolean }>> {
    const { actor } = input
    const read = await this.vault.readPage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor,
      payload: { pageId: INDEX_PAGE_ID, vaultPath: INDEX_VAULT_PATH },
    })

    const row = `| [[${pageId}]] ${title} | \`${vaultPath}\` |`
    let content: string
    if (!read.ok) {
      content = ["# Index", "", "| Page | Path |", "|------|------|", row, ""].join("\n")
    } else {
      if (read.data.content.includes(`[[${pageId}]]`)) return indexResponse(false)
      content = `${read.data.content.trimEnd()}\n${row}\n`
    }

    const written = await this.vault.writePage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor,
      payload: {
        pageId: INDEX_PAGE_ID,
        pageKind: VaultPageKindSchema.enum.notebook,
        vaultPath: INDEX_VAULT_PATH,
        content,
        message: `system: index + ${pageId}`,
        branch: input.payload.branch,
      },
    })
    if (!written.ok) {
      const request = { requestId: randomUUID() }
      return { ...errorResponse(request, Date.now(), written.error), durationMs: 0 }
    }
    return indexResponse(true)
  }

  // Not implemented; always returns an error
  async verifyPage(
    _input: unknown,
  ): Promise<ServiceOutput<{ passed: boolean; failures: unknown[] }>> {
    const message = "verifyPage is not implemented"
    const error = createError(ErrorCodes.NOT_IMPLEMENTED, ErrorKinds.infra, message)
    const request = { requestId: randomUUID() }
    return { ...errorResponse(request, Date.now(), error), durationMs: 0 }
  }
}
