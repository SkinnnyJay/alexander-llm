import { randomUUID } from "node:crypto"
import { mkdirSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { ServiceOutput, WritePageInput, WriteRawInput } from "@alexander-llm/contracts"
import { ErrorCodes, isAppError } from "@alexander-llm/errors"
import type { SimpleGit } from "simple-git"
import { HEAD_REF, SYSTEM_DIR, UTF8 } from "../constants"
import { writeFailed } from "../errors"
import { assertAllowedVaultWritePath, assertInsideVault } from "../helpers/allowed-write-path"
import { formatCommitMessage } from "../helpers/commit-message"
import { sourceIdToRawPath } from "../helpers/paths"
import { appendPolicyAuditLine } from "../helpers/policy-audit"
import { readSourcesJson, writeSourcesJson } from "../helpers/sources-json"
import { fail, ok } from "../respond"

const SOURCES_PATH = "system/sources.json"

/** Atomic write: write to a temp file, then rename over the target. */
function writeInsideVault(vaultPath: string, relPath: string, content: string): void {
  const fullPath = join(vaultPath, relPath)
  mkdirSync(dirname(fullPath), { recursive: true })
  assertInsideVault(vaultPath, dirname(fullPath))
  // Exclusive create under a random name: a symlink planted at a guessable path is never followed.
  const tmpPath = `${fullPath}.${randomUUID()}.tmp`
  writeFileSync(tmpPath, content, { encoding: UTF8, flag: "wx" })
  renameSync(tmpPath, fullPath)
}

/**
 * Skips the checkout when already on the target branch, or on an unborn repo (no commits
 * yet). Fails loudly if the checkout to a different branch actually fails.
 */
async function checkoutBranch(git: SimpleGit, branch: string): Promise<void> {
  const current = await git.revparse(["--abbrev-ref", HEAD_REF]).catch(() => HEAD_REF)
  if (current !== HEAD_REF && current !== branch) {
    await git.checkout(branch)
  }
}

async function commitPaths(
  git: SimpleGit,
  paths: string[],
  input: WriteRawInput | WritePageInput,
): Promise<string> {
  await checkoutBranch(git, input.payload.branch)
  await git.add(paths)
  const result = await git.commit(
    formatCommitMessage(input.payload.message, {
      actor: input.actor,
      requestId: input.requestId,
      occurredAt: input.requestedAt,
    }),
  )
  return result.commit
}

/** Audits a policy denial and returns it as is; anything else becomes a write failure. */
function writeFailure(
  vaultPath: string,
  input: WriteRawInput | WritePageInput,
  denied: { op: string; path: string },
  err: unknown,
) {
  if (!(isAppError(err) && err.code === ErrorCodes.POLICY_DENIED)) {
    return fail(input, writeFailed(err))
  }
  try {
    appendPolicyAuditLine(vaultPath, {
      event: "write_denied",
      ...denied,
      actor: input.actor,
      requestId: input.requestId,
    })
  } catch {
    /* ignore audit failures */
  }
  return fail(input, err)
}

export async function writeRaw(
  vaultPath: string,
  git: SimpleGit,
  input: WriteRawInput,
): Promise<ServiceOutput<{ commitHash: string; vaultPath: string; isDuplicate?: boolean }>> {
  const rawPath = sourceIdToRawPath(input.payload.sourceId)
  try {
    assertAllowedVaultWritePath(rawPath)
    const { content, contentHash, sourceId, uri } = input.payload

    // Cross-run dedup: check sources.json before writing
    const sources = readSourcesJson(vaultPath)
    if (sources[sourceId]?.contentHash === contentHash) {
      return ok(input, { commitHash: "", vaultPath: rawPath, isDuplicate: true })
    }

    writeInsideVault(vaultPath, rawPath, content)
    sources[sourceId] = { contentHash, rawPath, uri, createdAt: new Date().toISOString() }
    mkdirSync(join(vaultPath, SYSTEM_DIR), { recursive: true })
    writeSourcesJson(vaultPath, sources)

    const commitHash = await commitPaths(git, [rawPath, SOURCES_PATH], input)
    return ok(input, { commitHash, vaultPath: rawPath, isDuplicate: false })
  } catch (err) {
    return writeFailure(vaultPath, input, { op: "writeRaw", path: rawPath }, err)
  }
}

export async function writePage(
  vaultPath: string,
  git: SimpleGit,
  input: WritePageInput,
): Promise<ServiceOutput<{ commitHash: string; vaultPath: string }>> {
  const relPath = input.payload.vaultPath
  try {
    assertAllowedVaultWritePath(relPath)
    writeInsideVault(vaultPath, relPath, input.payload.content)
    const commitHash = await commitPaths(git, [relPath], input)
    return ok(input, { commitHash, vaultPath: relPath })
  } catch (err) {
    return writeFailure(vaultPath, input, { op: "writePage", path: relPath }, err)
  }
}
