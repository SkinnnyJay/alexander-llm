import { writeFileSync, mkdirSync } from "fs"
import { join, dirname } from "path"
import type { SimpleGit } from "simple-git"
import { createError } from "@alexander-llm/errors"
import { sourceIdToRawPath } from "../helpers/paths"
import { readSourcesJson, writeSourcesJson } from "../helpers/sources-json"
import { formatCommitMessage } from "../helpers/commit-message"
import type { ServiceOutput, WriteRawInput, WritePageInput } from "@alexander-llm/contracts"

export async function writeRaw(
  vaultPath: string,
  git: SimpleGit,
  input: WriteRawInput,
): Promise<ServiceOutput<{ commitHash: string; vaultPath: string }>> {
  try {
    const { content, contentHash, sourceId, uri, message, branch } = input.payload
    const rawPath = sourceIdToRawPath(sourceId)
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
  try {
    const { vaultPath: relPath, content, message, branch } = input.payload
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
    return {
      ok: false,
      error: createError("VAULT_WRITE_FAILED", "infra", String(err), {}, err),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }
}
