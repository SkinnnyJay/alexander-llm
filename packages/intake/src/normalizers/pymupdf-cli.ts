import { execFileSync } from "node:child_process"
import { existsSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { BYTES_PER_MIB, TEMP_PDF_NAME, UTF8, WINDOWS_PLATFORM } from "../constants"
import { withTempDir } from "../helpers/temp-dir"

/**
 * PyMuPDF (`pip install pymupdf`) — often stronger text/layout extraction than pdf.js alone.
 * @see https://pymupdf.readthedocs.io/
 */

export const PYMUPDF = "pymupdf"
const MAX_OUTPUT_MIB = 128

export function pymupdfDisabled(): boolean {
  return process.env.COMPENDIUM_PYMUPDF === "0"
}

function defaultScriptPath(): string {
  const fromEnv = process.env.COMPENDIUM_PYMUPDF_SCRIPT?.trim()
  if (fromEnv) return fromEnv
  return join(process.cwd(), "scripts", "pymupdf_extract.py")
}

function venvPython(...segments: string[]): string {
  return join(process.cwd(), ".venv", ...segments)
}

function resolvePython(): string {
  const fromEnv = process.env.COMPENDIUM_PYMUPDF_PYTHON?.trim()
  if (fromEnv) return fromEnv
  const windows = process.platform === WINDOWS_PLATFORM
  const candidates = [venvPython("bin", "python3"), venvPython("bin", "python")]
  if (windows) candidates.push(venvPython("Scripts", "python.exe"))
  return candidates.find((path) => existsSync(path)) ?? (windows ? "python" : "python3")
}

/**
 * Run `scripts/pymupdf_extract.py` on a PDF path; return stdout or null on failure / missing deps.
 */
export function runPyMuPdfExtractFile(pdfPath: string): string | null {
  if (pymupdfDisabled()) return null
  const script = defaultScriptPath()
  if (!existsSync(script)) return null
  const python = resolvePython()
  try {
    const out = execFileSync(python, [script, pdfPath], {
      encoding: UTF8,
      maxBuffer: MAX_OUTPUT_MIB * BYTES_PER_MIB,
      env: { ...process.env, PYTHONIOENCODING: UTF8 },
    })
    return out.trim() || null
  } catch {
    return null
  }
}

/** Write PDF bytes to a temp file and run PyMuPDF extract (for URL downloads). */
export function runPyMuPdfExtractBuffer(buf: Buffer): string | null {
  if (pymupdfDisabled()) return null
  return withTempDir("compendium-pymupdf-", (dir) => {
    const pdfPath = join(dir, TEMP_PDF_NAME)
    writeFileSync(pdfPath, buf)
    return runPyMuPdfExtractFile(pdfPath)
  })
}
