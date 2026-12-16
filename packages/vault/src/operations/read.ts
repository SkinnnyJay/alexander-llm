import { existsSync, readFileSync } from "node:fs"
import { join, normalize } from "node:path"
import type { ReadPageInput, ReadRawInput, ServiceOutput } from "@alexander-llm/contracts"
import { UTF8 } from "../constants"
import { pathEscape, readFailed } from "../errors"
import { assertInsideVault } from "../helpers/allowed-write-path"
import { sourceIdToRawPath } from "../helpers/paths"
import { fail, ok } from "../respond"

export function readRaw(
  vaultPath: string,
  input: ReadRawInput,
): ServiceOutput<{ content: string; rawPath: string }> {
  const rawPath = sourceIdToRawPath(input.payload.sourceId)
  const fullPath = join(vaultPath, rawPath)

  assertInsideVault(vaultPath, fullPath)

  if (!existsSync(fullPath)) return fail(input, readFailed(`Raw file not found: ${rawPath}`))

  return ok(input, { content: readFileSync(fullPath, UTF8), rawPath })
}

export function readPage(
  vaultPath: string,
  input: ReadPageInput,
): ServiceOutput<{ content: string; vaultPath: string }> {
  const rel = normalize(input.payload.vaultPath)
  if (rel.includes("..") || rel.startsWith("/")) {
    return fail(input, pathEscape(`Invalid vault path: ${input.payload.vaultPath}`))
  }

  const fullPath = join(vaultPath, rel)
  assertInsideVault(vaultPath, fullPath)

  if (!existsSync(fullPath)) {
    return fail(input, readFailed(`Page not found: ${input.payload.vaultPath}`))
  }

  const content = readFileSync(fullPath, UTF8)
  return ok(input, { content, vaultPath: input.payload.vaultPath })
}
