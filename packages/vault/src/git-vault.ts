import { simpleGit } from "simple-git"
import type { VaultPort, VaultCommit, VaultBranchHead } from "@alexander-llm/application"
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
import { AsyncMutex } from "./mutex"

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

  async writeRaw(input: WriteRawInput) {
    await this.writeMutex.acquire()
    try {
      return await writeRaw(this.vaultPath, this.git, input)
    } finally {
      this.writeMutex.release()
    }
  }

  async writePage(input: WritePageInput) {
    await this.writeMutex.acquire()
    try {
      return await writePage(this.vaultPath, this.git, input)
    } finally {
      this.writeMutex.release()
    }
  }

  async appendJournal(input: AppendJournalInput) {
    await this.writeMutex.acquire()
    try {
      return await appendJournal(this.vaultPath, this.git, input)
    } finally {
      this.writeMutex.release()
    }
  }

  async branch(input: BranchInput) {
    await this.writeMutex.acquire()
    try {
      return await branch(this.git, input)
    } finally {
      this.writeMutex.release()
    }
  }

  async merge(input: MergeInput) {
    await this.writeMutex.acquire()
    try {
      return await merge(this.git, input)
    } finally {
      this.writeMutex.release()
    }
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

  async log(maxCount = 80): Promise<VaultCommit[]> {
    const raw = await this.git.raw([
      "log",
      `--max-count=${maxCount}`,
      "--date=iso-strict",
      "--pretty=format:COMMIT%n%H%n%P%n%s%n%an%n%ai",
      "HEAD",
    ])
    const commits: VaultCommit[] = []
    const lines = raw.split("\n")
    let i = 0
    while (i < lines.length) {
      if (lines[i] !== "COMMIT") { i++; continue }
      i++
      const sha = lines[i++]?.trim() ?? ""
      const parentsLine = lines[i++]?.trim() ?? ""
      const message = lines[i++] ?? ""
      const authorName = lines[i++]?.trim() ?? ""
      const authorDate = lines[i++]?.trim() ?? ""
      if (!sha) continue
      commits.push({
        sha,
        message,
        authorName,
        authorDate,
        parentShas: parentsLine ? parentsLine.split(/\s+/).filter(Boolean) : [],
      })
    }
    return commits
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
