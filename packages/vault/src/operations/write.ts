import { mkdirSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import type { ServiceOutput, WritePageInput, WriteRawInput } from "@alexander-llm/contracts"
import { createError, isAppError } from "@alexander-llm/errors"
import type { SimpleGit } from "simple-git"
import { assertAllowedVaultWritePath, assertInsideVault } from "../helpers/allowed-write-path"
import { formatCommitMessage } from "../helpers/commit-message"
import { sourceIdToRawPath } from "../helpers/paths"
import { appendPolicyAuditLine } from "../helpers/policy-audit"
import { readSourcesJson, writeSourcesJson } from "../helpers/sources-json"

export async function writeRaw(
  vaultPath: string,
  git: SimpleGit,
  input: WriteRawInput,
): Promise<ServiceOutput<{ commitHash: string; vaultPath: string; isDuplicate?: boolean }>> {
  const rawPath = sourceIdToRawPath(input.payload.sourceId)
  try {
    assertAllowedVaultWritePath(rawPath)
    const { content, contentHash, sourceId, uri, message, branch } = input.payload
    const fullPath = join(vaultPath, rawPath)

    // Cross-run dedup: check sources.json before writing
    const sources = readSourcesJson(vaultPath)
    if (sources[sourceId]?.contentHash === contentHash) {
      return {
        ok: true,
        data: { commitHash: "", vaultPath: rawPath, isDuplicate: true },
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: 0,
      }
    }

    mkdirSync(dirname(fullPath), { recursive: true })
    assertInsideVault(vaultPath, dirname(fullPath))
    // Atomic write: write to temp file then rename
    const tmpPath = `${fullPath}.tmp`
    writeFileSync(tmpPath, content, "utf-8")
    renameSync(tmpPath, fullPath)

    sources[sourceId] = { contentHash, rawPath, uri, createdAt: new Date().toISOString() }
    mkdirSync(join(vaultPath, "system"), { recursive: true })
    writeSourcesJson(vaultPath, sources)

    // Skip checkout if already on the target branch, or on an unborn repo (no commits yet).
    // Fail loud if the checkout to a different branch actually fails.
    const currentBranch = await git.revparse(["--abbrev-ref", "HEAD"]).catch(() => "HEAD")
    if (currentBranch !== "HEAD" && currentBranch !== branch) {
      await git.checkout(branch)
    }
    await git.add([rawPath, "system/sources.json"])
    const commitResult = await git.commit(
      formatCommitMessage(message, {
        actor: input.actor,
        requestId: input.requestId,
        occurredAt: input.requestedAt,
      }),
    )

    return {
      ok: true,
      data: { commitHash: commitResult.commit, vaultPath: rawPath, isDuplicate: false },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  } catch (err) {
    if (isAppError(err) && err.code === "POLICY_DENIED") {
      try {
        appendPolicyAuditLine(vaultPath, {
          event: "write_denied",
          op: "writeRaw",
          path: rawPath,
          actor: input.actor,
          requestId: input.requestId,
        })
      } catch {
        /* ignore audit failures */
      }
      return {
        ok: false,
        error: err,
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: 0,
      }
    }
    return {
      ok: false,
      error: createError("VAULT_WRITE_FAILED", "infra", String(err), {}, err),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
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
    const { content, message, branch } = input.payload
    const fullPath = join(vaultPath, relPath)

    mkdirSync(dirname(fullPath), { recursive: true })
    assertInsideVault(vaultPath, dirname(fullPath))
    // Atomic write: write to temp file then rename
    const tmpPath = `${fullPath}.tmp`
    writeFileSync(tmpPath, content, "utf-8")
    renameSync(tmpPath, fullPath)

    // Skip checkout if already on the target branch, or on an unborn repo (no commits yet).
    // Fail loud if the checkout to a different branch actually fails.
    const currentBranch = await git.revparse(["--abbrev-ref", "HEAD"]).catch(() => "HEAD")
    if (currentBranch !== "HEAD" && currentBranch !== branch) {
      await git.checkout(branch)
    }
    await git.add([relPath])
    const commitResult = await git.commit(
      formatCommitMessage(message, {
        actor: input.actor,
        requestId: input.requestId,
        occurredAt: input.requestedAt,
      }),
    )

    return {
      ok: true,
      data: { commitHash: commitResult.commit, vaultPath: relPath },
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  } catch (err) {
    if (isAppError(err) && err.code === "POLICY_DENIED") {
      try {
        appendPolicyAuditLine(vaultPath, {
          event: "write_denied",
          op: "writePage",
          path: relPath,
          actor: input.actor,
          requestId: input.requestId,
        })
      } catch {
        /* ignore audit failures */
      }
      return {
        ok: false,
        error: err,
        requestId: input.requestId,
        respondedAt: new Date().toISOString(),
        durationMs: 0,
      }
    }
    return {
      ok: false,
      error: createError("VAULT_WRITE_FAILED", "infra", String(err), {}, err),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }
}
