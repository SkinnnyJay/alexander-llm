import type {
  BranchInput,
  DiffInput,
  FileDiff,
  MergeInput,
  ServiceOutput,
} from "@alexander-llm/contracts"
import type { SimpleGit } from "simple-git"
import { HEAD_REF } from "../constants"
import { readFailed, writeFailed } from "../errors"
import { formatCommitMessage } from "../helpers/commit-message"
import { fail, ok } from "../respond"

/** A ref that starts with a dash would be read by git as an option, not a revision. */
function assertRef(...refs: string[]): void {
  for (const ref of refs) {
    if (ref.startsWith("-")) throw new Error(`Invalid ref: ${ref}`)
  }
}

export async function branch(
  git: SimpleGit,
  input: BranchInput,
): Promise<ServiceOutput<{ ref: string }>> {
  try {
    assertRef(input.payload.name, input.payload.from)
    await git.checkoutBranch(input.payload.name, input.payload.from)
    return ok(input, { ref: input.payload.name })
  } catch (err) {
    return fail(input, writeFailed(err))
  }
}

export async function merge(
  git: SimpleGit,
  input: MergeInput,
): Promise<ServiceOutput<{ commitHash: string }>> {
  try {
    assertRef(input.payload.from, input.payload.into)
    await git.checkout(input.payload.into)
    await git.merge([input.payload.from, "-m", formatCommitMessage(input.payload.message)])
    const hash = await git.revparse([HEAD_REF])
    return ok(input, { commitHash: hash })
  } catch (err) {
    return fail(input, writeFailed(err))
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
    assertRef(input.payload.from, input.payload.to)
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
    return ok(input, {
      fromCommit: input.payload.from,
      toCommit: input.payload.to,
      files,
      summary: { filesChanged: files.length, additions: 0, deletions: 0 },
    })
  } catch (err) {
    return fail(input, readFailed(String(err), err))
  }
}
