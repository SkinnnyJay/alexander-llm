import type {
  BranchInput,
  DiffInput,
  FileDiff,
  MergeInput,
  ServiceOutput,
} from "@alexander-llm/contracts"
import { createError } from "@alexander-llm/errors"
import type { SimpleGit } from "simple-git"
import { formatCommitMessage } from "../helpers/commit-message"

export async function branch(
  git: SimpleGit,
  input: BranchInput,
): Promise<ServiceOutput<{ ref: string }>> {
  try {
    await git.checkoutBranch(input.payload.name, input.payload.from)
    return {
      ok: true,
      data: { ref: input.payload.name },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  } catch (err) {
    return {
      ok: false,
      error: createError("VAULT_WRITE_FAILED", "infra", String(err), {}, err),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }
}

export async function merge(
  git: SimpleGit,
  input: MergeInput,
): Promise<ServiceOutput<{ commitHash: string }>> {
  try {
    await git.checkout(input.payload.into)
    await git.merge([input.payload.from, "-m", formatCommitMessage(input.payload.message)])
    const hash = await git.revparse(["HEAD"])
    return {
      ok: true,
      data: { commitHash: hash },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  } catch (err) {
    return {
      ok: false,
      error: createError("VAULT_WRITE_FAILED", "infra", String(err), {}, err),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }
}

export async function diff(
  git: SimpleGit,
  input: DiffInput,
): Promise<
  ServiceOutput<{
    fromCommit: string
    toCommit: string
    files: FileDiff[]
    summary: { filesChanged: number; additions: number; deletions: number }
  }>
> {
  try {
    const raw = await git.diff([`${input.payload.from}..${input.payload.to}`])
    const files: FileDiff[] = [
      {
        vaultPath: "(combined)",
        status: "modified",
        additions: 0,
        deletions: 0,
        patch: raw,
      },
    ]
    return {
      ok: true,
      data: {
        fromCommit: input.payload.from,
        toCommit: input.payload.to,
        files,
        summary: { filesChanged: files.length, additions: 0, deletions: 0 },
      },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  } catch (err) {
    return {
      ok: false,
      error: createError("VAULT_READ_FAILED", "infra", String(err), {}, err),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }
}
