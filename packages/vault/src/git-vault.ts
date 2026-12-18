import type { VaultBranchHead, VaultCommit, VaultPort } from "@alexander-llm/application"
import type {
  AppendJournalInput,
  BranchInput,
  DiffInput,
  FileDiff,
  MergeInput,
  ReadPageInput,
  ReadRawInput,
  ServiceOutput,
  WritePageInput,
  WriteRawInput,
} from "@alexander-llm/contracts"
import { simpleGit } from "simple-git"
import { HEAD_REF } from "./constants"
import { acquireVaultFileLock } from "./file-lock"
import { GIT_LOG_FORMAT, parseGitLog } from "./helpers/git-log"
import { AsyncMutex } from "./mutex"
import { branch, diff, merge } from "./operations/git-ops"
import { appendJournal } from "./operations/journal"
import { readPage, readRaw } from "./operations/read"
import { writePage, writeRaw } from "./operations/write"

const DEFAULT_LOG_COUNT = 80

export class GitVault implements VaultPort {
  private readonly git: ReturnType<typeof simpleGit>
  private readonly writeMutex = new AsyncMutex()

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
    return this.exclusive(() => writeRaw(this.vaultPath, this.git, input))
  }

  writePage(input: WritePageInput) {
    return this.exclusive(() => writePage(this.vaultPath, this.git, input))
  }

  appendJournal(input: AppendJournalInput) {
    return this.exclusive(() => appendJournal(this.vaultPath, this.git, input))
  }

  branch(input: BranchInput) {
    return this.exclusive(() => branch(this.git, input))
  }

  merge(input: MergeInput) {
    return this.exclusive(() => merge(this.git, input))
  }

  diff(input: DiffInput): Promise<
    ServiceOutput<{
      fromCommit: string
      toCommit: string
      files: FileDiff[]
      summary: { filesChanged: number; additions: number; deletions: number }
    }>
  > {
    return diff(this.git, input)
  }

  async log(maxCount = DEFAULT_LOG_COUNT): Promise<VaultCommit[]> {
    const raw = await this.git.raw([
      "log",
      `--max-count=${maxCount}`,
      "--date=iso-strict",
      GIT_LOG_FORMAT,
      HEAD_REF,
    ])
    return parseGitLog(raw)
  }

  private async exclusive<T>(operation: () => Promise<T>): Promise<T> {
    await this.writeMutex.acquire()
    let releaseFileLock: (() => void) | undefined
    try {
      releaseFileLock = await acquireVaultFileLock(this.vaultPath)
      return await operation()
    } finally {
      releaseFileLock?.()
      this.writeMutex.release()
    }
  }

  async branchList(): Promise<{ branches: VaultBranchHead[]; current: string }> {
    const br = await this.git.branchLocal()
    return {
      branches: br.all.map((name) => ({
        name,
        commitSha: br.branches[name]?.commit ?? "",
      })),
      current: br.current,
    }
  }
}
