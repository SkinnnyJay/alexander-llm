import { existsSync, readFileSync } from "node:fs"
import { join, normalize, relative } from "node:path"
import type { ReadPageInput, ReadRawInput, ServiceOutput } from "@alexander-llm/contracts"
import { createError } from "@alexander-llm/errors"
import { assertInsideVault } from "../helpers/allowed-write-path"
import { sourceIdToRawPath } from "../helpers/paths"

export function readRaw(
  vaultPath: string,
  input: ReadRawInput,
): ServiceOutput<{ content: string; rawPath: string }> {
  const rawPath = sourceIdToRawPath(input.payload.sourceId)
  const fullPath = join(vaultPath, rawPath)

  assertInsideVault(vaultPath, fullPath)

  if (!existsSync(fullPath)) {
    return {
      ok: false,
      error: createError("VAULT_READ_FAILED", "infra", `Raw file not found: ${rawPath}`),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }

  const content = readFileSync(fullPath, "utf-8")
  return {
    ok: true,
    data: { content, rawPath },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: 0,
  }
}

export function readPage(
  vaultPath: string,
  input: ReadPageInput,
): ServiceOutput<{ content: string; vaultPath: string }> {
  const rel = normalize(input.payload.vaultPath)
  if (rel.includes("..") || rel.startsWith("/")) {
    return {
      ok: false,
      error: createError("PATH_ESCAPE", "domain", `Invalid vault path: ${input.payload.vaultPath}`),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }

  const fullPath = join(vaultPath, rel)
  assertInsideVault(vaultPath, fullPath)

  if (!existsSync(fullPath)) {
    return {
      ok: false,
      error: createError(
        "VAULT_READ_FAILED",
        "infra",
        `Page not found: ${input.payload.vaultPath}`,
      ),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: 0,
    }
  }

  const content = readFileSync(fullPath, "utf-8")
  return {
    ok: true,
    data: { content, vaultPath: input.payload.vaultPath },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: 0,
  }
}
