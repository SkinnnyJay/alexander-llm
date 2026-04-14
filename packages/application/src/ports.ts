import type { ServiceOutput } from "@alexander-llm/contracts"
import type {
  ReadRawInput,
  ReadPageInput,
  WriteRawInput,
  WritePageInput,
  AppendJournalInput,
  BranchInput,
  MergeInput,
  DiffInput,
  FileDiff,
} from "@alexander-llm/contracts"

export interface VaultPort {
  readRaw(input: ReadRawInput): Promise<ServiceOutput<{ content: string; rawPath: string }>>
  readPage(input: ReadPageInput): Promise<ServiceOutput<{ content: string; vaultPath: string }>>
  writeRaw(input: WriteRawInput): Promise<ServiceOutput<{ commitHash: string; vaultPath: string }>>
  writePage(input: WritePageInput): Promise<ServiceOutput<{ commitHash: string; vaultPath: string }>>
  appendJournal(input: AppendJournalInput): Promise<
    ServiceOutput<{ commitHash: string; entriesWritten: number }>
  >
  branch(input: BranchInput): Promise<ServiceOutput<{ ref: string }>>
  merge(input: MergeInput): Promise<ServiceOutput<{ commitHash: string }>>
  diff(
    input: DiffInput,
  ): Promise<
    ServiceOutput<{
      fromCommit: string
      toCommit: string
      files: FileDiff[]
      summary: { filesChanged: number; additions: number; deletions: number }
    }>
  >
}

export interface IntakePort {
  normalizeSource(input: {
    requestId: string
    requestedAt: string
    actor: string
    payload: {
      uri: string
      tags?: string[] | undefined
      priority: string
      ingestProfile?:
        | "auto"
        | "url"
        | "youtube"
        | "pdf"
        | "file"
        | "article"
        | "crawl"
        | "batch"
        | undefined
      cwd?: string | undefined
    }
  }): Promise<
    ServiceOutput<{
      sourceId: string
      contentHash: string
      rawPath: string
      commitHash: string
      isDuplicate: boolean
      suggestedPageKind: "entity" | "concept" | "synthesis" | "notebook"
    }>
  >
}

export interface ProcessingPort {
  compilePage(input: {
    requestId: string
    requestedAt: string
    actor: string
    payload: { sourceId: string; pageKind: string; branch: string; force: boolean }
  }): Promise<
    ServiceOutput<{
      pageId: string
      vaultPath: string
      commitHash: string
      claimIds: string[]
      backlinks: string[]
      indexUpdated: boolean
      logUpdated: boolean
    }>
  >
  verifyPage(input: unknown): Promise<ServiceOutput<{ passed: boolean; failures: unknown[] }>>
}
