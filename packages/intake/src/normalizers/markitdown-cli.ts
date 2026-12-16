import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { BYTES_PER_MIB, UTF8 } from "../constants"
import { withTempDir } from "../helpers/temp-dir"

/**
 * Microsoft MarkItDown is distributed as a **Python** CLI (`pip install 'markitdown[all]'`).
 * There is no official `@microsoft/markitdown` npm package; we shell out to `markitdown`.
 *
 * @see https://github.com/microsoft/markitdown
 */

export const MARKITDOWN = "markitdown"
const MAX_OUTPUT_MIB = 128

export function markitdownDisabled(): boolean {
  return process.env.COMPENDIUM_MARKITDOWN === "0"
}

/** Extra CLI args after the binary (rarely needed). */
export function buildMarkitdownArgs(filePath: string): string[] {
  const endpoint = process.env.COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT?.trim()
  if (endpoint) {
    return ["-d", "-e", endpoint, filePath]
  }
  return [filePath]
}

/**
 * Run `markitdown <file>` and return stdout markdown, or null if the CLI is missing or fails.
 * Set `COMPENDIUM_MARKITDOWN_BIN` to override the executable (default `markitdown`).
 * Set `COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT` to pass `-d -e` for Azure Document Intelligence
 * (configure API key per Microsoft / Azure SDK env vars for your resource).
 */
export function runMarkitdownOnFile(filePath: string): string | null {
  if (markitdownDisabled()) return null
  const bin = process.env.COMPENDIUM_MARKITDOWN_BIN?.trim() || MARKITDOWN
  try {
    const args = buildMarkitdownArgs(filePath)
    const out = execFileSync(bin, args, {
      encoding: UTF8,
      maxBuffer: MAX_OUTPUT_MIB * BYTES_PER_MIB,
    })
    return out.trim() || null
  } catch {
    return null
  }
}

/** Write buffer to a temp file with the given extension, run MarkItDown, then delete the temp dir. */
export function runMarkitdownOnBuffer(buf: Buffer, extension: string): string | null {
  if (markitdownDisabled()) return null
  const ext = extension.startsWith(".") ? extension : `.${extension}`
  return withTempDir("compendium-markitdown-", (dir) => {
    const inputPath = join(dir, `input${ext}`)
    writeFileSync(inputPath, buf)
    return runMarkitdownOnFile(inputPath)
  })
}
