import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

/**
 * PyMuPDF (`pip install pymupdf`) — often stronger text/layout extraction than pdf.js alone.
 * @see https://pymupdf.readthedocs.io/
 */

export function pymupdfDisabled(): boolean {
  return process.env.COMPENDIUM_PYMUPDF === "0"
}

function defaultScriptPath(): string {
  const fromEnv = process.env.COMPENDIUM_PYMUPDF_SCRIPT?.trim()
  if (fromEnv) return fromEnv
  return join(process.cwd(), "scripts", "pymupdf_extract.py")
}

function resolvePython(): string {
  const fromEnv = process.env.COMPENDIUM_PYMUPDF_PYTHON?.trim()
  if (fromEnv) return fromEnv
  const venvUnix = join(process.cwd(), ".venv", "bin", "python3")
  const venvUnixAlt = join(process.cwd(), ".venv", "bin", "python")
  if (existsSync(venvUnix)) return venvUnix
  if (existsSync(venvUnixAlt)) return venvUnixAlt
  if (process.platform === "win32") {
    const venvWin = join(process.cwd(), ".venv", "Scripts", "python.exe")
    if (existsSync(venvWin)) return venvWin
  }
  return process.platform === "win32" ? "python" : "python3"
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
      encoding: "utf-8",
      maxBuffer: 128 * 1024 * 1024,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    })
    return out.trim() || null
  } catch {
    return null
  }
}

/** Write PDF bytes to a temp file and run PyMuPDF extract (for URL downloads). */
export function runPyMuPdfExtractBuffer(buf: Buffer): string | null {
  if (pymupdfDisabled()) return null
  const dir = mkdtempSync(join(tmpdir(), "compendium-pymupdf-"))
  const pdfPath = join(dir, "in.pdf")
  try {
    writeFileSync(pdfPath, buf)
    return runPyMuPdfExtractFile(pdfPath)
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
}
