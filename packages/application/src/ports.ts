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

export interface VaultCommit {
  sha: string
  message: string
  authorName: string
  authorDate: string
  parentShas: string[]
}

export interface VaultBranchHead {
  name: string
  commitSha: string
}

export interface VaultPort {
  readRaw(input: ReadRawInput): Promise<ServiceOutput<{ content: string; rawPath: string }>>
  readPage(input: ReadPageInput): Promise<ServiceOutput<{ content: string; vaultPath: string }>>
  writeRaw(input: WriteRawInput): Promise<ServiceOutput<{ commitHash: string; vaultPath: string; isDuplicate?: boolean }>>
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
  log?(maxCount?: number): Promise<VaultCommit[]>
  branchList?(): Promise<{ branches: VaultBranchHead[]; current: string }>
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
    payload: { sourceId: string; pageKind: string; branch: string }
  }): Promise<
    ServiceOutput<{
      pageId: string
      title: string
      vaultPath: string
      commitHash: string
      claimIds: string[]
      backlinks: string[]
      indexUpdated: boolean
      logUpdated: boolean
      mode: "llm" | "passthrough"
    }>
  >
  // Not implemented; always returns an error
  verifyPage(input: unknown): Promise<ServiceOutput<{ passed: boolean; failures: unknown[] }>>
}

export interface RetrievalPort {
  search(
    vaultPath: string,
    query: string,
    limit?: number,
  ): Promise<Array<{ vaultPath: string; title: string; snippet: string; score: number }>>

  readSnippets(
    vaultPath: string,
    hits: Array<{ vaultPath: string; title: string; snippet: string; score: number }>,
    maxCharsPerHit?: number,
  ): Promise<string>
}

export type LlmPortRole = "answer" | "judge" | "verify" | "debate"

export interface LlmPort {
  completeText(params: {
    role: LlmPortRole
    system: string
    user: string
  }): Promise<string>
}

export interface RunnerPort {
  exec(cmd: string[], timeoutMs?: number): Promise<{ stdout: string; stderr: string }>
}
