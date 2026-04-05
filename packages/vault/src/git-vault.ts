import { simpleGit } from "simple-git"
import type { VaultPort } from "@alexander-llm/application"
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
import type { ServiceOutput } from "@alexander-llm/contracts"
import { readRaw, readPage } from "./operations/read"
import { writeRaw, writePage } from "./operations/write"
import { appendJournal } from "./operations/journal"
import { branch, merge, diff } from "./operations/git-ops"

export class GitVault implements VaultPort {
  private readonly git: ReturnType<typeof simpleGit>

  constructor(private readonly vaultPath: string) {
    this.git = simpleGit(vaultPath)
  }

  readRaw(input: ReadRawInput) {
    return Promise.resolve(readRaw(this.vaultPath, input))
  }

  readPage(input: ReadPageInput) {
    return Promise.resolve(readPage(this.vaultPath, input))
  }

  writeRaw(input: WriteRawInput) {
    return writeRaw(this.vaultPath, this.git, input)
  }

  writePage(input: WritePageInput) {
    return writePage(this.vaultPath, this.git, input)
  }

  appendJournal(input: AppendJournalInput) {
    return appendJournal(this.vaultPath, this.git, input)
  }

  branch(input: BranchInput) {
    return branch(this.git, input)
  }

  merge(input: MergeInput) {
    return merge(this.git, input)
  }

  diff(
    input: DiffInput,
  ): Promise<
    ServiceOutput<{
      fromCommit: string
      toCommit: string
      files: FileDiff[]
      summary: { filesChanged: number; additions: number; deletions: number }
    }>
  > {
    return diff(this.git, input)
  }
}
