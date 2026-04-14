import { writeFileSync, mkdirSync } from "fs"
import { join, dirname } from "path"
import type { SimpleGit } from "simple-git"
import { createError, isAppError } from "@alexander-llm/errors"
import { assertAllowedVaultWritePath } from "../helpers/allowed-write-path"
import { appendPolicyAuditLine } from "../helpers/policy-audit"
import { sourceIdToRawPath } from "../helpers/paths"
import { readSourcesJson, writeSourcesJson } from "../helpers/sources-json"
import { formatCommitMessage } from "../helpers/commit-message"
import type { ServiceOutput, WriteRawInput, WritePageInput } from "@alexander-llm/contracts"

export async function writeRaw(
  vaultPath: string,
  git: SimpleGit,
  input: WriteRawInput,
): Promise<ServiceOutput<{ commitHash: string; vaultPath: string }>> {
  const rawPath = sourceIdToRawPath(input.payload.sourceId)
  try {
    assertAllowedVaultWritePath(rawPath)
    const { content, contentHash, sourceId, uri, message, branch } = input.payload
    const fullPath = join(vaultPath, rawPath)

    mkdirSync(dirname(fullPath), { recursive: true })
    writeFileSync(fullPath, content, "utf-8")

    const sources = readSourcesJson(vaultPath)
    sources[sourceId] = { contentHash, rawPath, uri, createdAt: new Date().toISOString() }
    mkdirSync(join(vaultPath, "system"), { recursive: true })
    writeSourcesJson(vaultPath, sources)

    await git.checkout(branch).catch(() => {})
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
      data: { commitHash: commitResult.commit, vaultPath: rawPath },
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
    writeFileSync(fullPath, content, "utf-8")

    await git.checkout(branch).catch(() => {})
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
