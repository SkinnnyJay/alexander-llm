import { execFileSync, spawnSync } from "node:child_process"
import { readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { BYTES_PER_MIB, TEMP_PDF_NAME, UTF8, WINDOWS_PLATFORM } from "../constants"
import { withTempDir } from "../helpers/temp-dir"

export const TESSERACT = "tesseract"

const DEFAULT_MAX_PAGES = 100
const MAX_PAGES_CAP = 500
const RASTER_DPI = "200"
const MAX_PAGE_TEXT_MIB = 16

export function ocrEnabled(): boolean {
  return process.env.COMPENDIUM_PDF_OCR === "1"
}

export function ocrToolsAvailable(): boolean {
  if (process.platform === WINDOWS_PLATFORM) return false
  const a = spawnSync("which", ["pdftoppm"], { encoding: UTF8 })
  const b = spawnSync("which", [TESSERACT], { encoding: UTF8 })
  return a.status === 0 && b.status === 0
}

function maxOcrPages(): number {
  const requested = parseInt(process.env.COMPENDIUM_PDF_OCR_MAX_PAGES || "", 10)
  return Math.min(MAX_PAGES_CAP, Math.max(1, requested || DEFAULT_MAX_PAGES))
}

function pageNumber(file: string): number {
  return parseInt(/-(\d+)\.png$/i.exec(file)?.[1] ?? "0", 10)
}

function ocrPages(buf: Buffer, dir: string): string | null {
  const pdfPath = join(dir, TEMP_PDF_NAME)
  writeFileSync(pdfPath, buf)
  const range = ["-f", "1", "-l", String(maxOcrPages())]
  execFileSync("pdftoppm", ["-png", "-r", RASTER_DPI, ...range, pdfPath, join(dir, "page")], {
    stdio: "pipe",
  })

  const chunks = readdirSync(dir)
    .filter((f) => f.endsWith(".png") && f.startsWith("page-"))
    .sort((a, b) => pageNumber(a) - pageNumber(b))
    .map((f) =>
      execFileSync(TESSERACT, [join(dir, f), "stdout", "-l", "eng"], {
        encoding: UTF8,
        maxBuffer: MAX_PAGE_TEXT_MIB * BYTES_PER_MIB,
      }).trim(),
    )
    .filter(Boolean)
  return chunks.length ? chunks.join("\n\n---\n\n") : null
}

/**
 * Rasterize PDF pages with Poppler `pdftoppm`, then OCR with `tesseract` (stdout).
 * Enable with **`COMPENDIUM_PDF_OCR=1`**. Slow but works for scanned PDFs.
 */
export function tryTesseractOcrFromPdfBuffer(buf: Buffer): string | null {
  if (!ocrEnabled()) return null
  if (!ocrToolsAvailable()) return null

  return withTempDir("compendium-pdf-ocr-", (dir) => {
    try {
      return ocrPages(buf, dir)
    } catch {
      return null
    }
  })
}
