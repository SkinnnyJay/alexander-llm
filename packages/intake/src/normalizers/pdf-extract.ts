import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runMarkitdownOnBuffer, runMarkitdownOnFile } from "./markitdown-cli"
import { runPyMuPdfExtractBuffer, runPyMuPdfExtractFile } from "./pymupdf-cli"

/** Page labels like "-- 12 of 36 --" (common in scanned PDFs with minimal text). */
const PAGE_LABEL_LINE = /^\s*--\s*\d+\s+of\s+\d+\s+--\s*$/i

/** Below this (after stripping page-label lines), we treat the PDF as text-poor / likely scanned. */
export const PDF_LOW_TEXT_THRESHOLD = 250

export function meaningfulAlphanumericCount(text: string): number {
  const lines = text.split(/\r?\n/)
  const kept = lines.filter((line) => !PAGE_LABEL_LINE.test(line.trim()))
  return kept.join("\n").replace(/[^a-zA-Z0-9]/g, "").length
}

/** Remove page-marker lines and collapse excessive blank lines (cleaner raw markdown in vault). */
export function stripPageLabelNoise(text: string): string {
  const lines = text.split(/\r?\n/)
  const kept = lines.filter((line) => !PAGE_LABEL_LINE.test(line.trim()))
  return kept
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

function scoreForPicking(text: string): number {
  return meaningfulAlphanumericCount(stripPageLabelNoise(text))
}

function ocrToolsAvailable(): boolean {
  if (process.platform === "win32") return false
  const a = spawnSync("which", ["pdftoppm"], { encoding: "utf-8" })
  const b = spawnSync("which", ["tesseract"], { encoding: "utf-8" })
  return a.status === 0 && b.status === 0
}

/**
 * Rasterize PDF pages with Poppler `pdftoppm`, then OCR with `tesseract` (stdout).
 * Enable with **`COMPENDIUM_PDF_OCR=1`**. Slow but works for scanned PDFs.
 */
export function tryTesseractOcrFromPdfBuffer(buf: Buffer): string | null {
  if (process.env.COMPENDIUM_PDF_OCR !== "1") return null
  if (!ocrToolsAvailable()) return null

  const maxPages = Math.min(
    500,
    Math.max(1, parseInt(process.env.COMPENDIUM_PDF_OCR_MAX_PAGES || "100", 10) || 100),
  )

  const dir = mkdtempSync(join(tmpdir(), "compendium-pdf-ocr-"))
  const pdfPath = join(dir, "in.pdf")
  const prefix = join(dir, "page")
  try {
    writeFileSync(pdfPath, buf)
    execFileSync(
      "pdftoppm",
      ["-png", "-r", "200", "-f", "1", "-l", String(maxPages), pdfPath, prefix],
      {
        stdio: "pipe",
      },
    )

    const pngs = readdirSync(dir)
      .filter((f) => f.endsWith(".png") && f.startsWith("page-"))
      .sort((a, b) => {
        const na = parseInt(/-(\d+)\.png$/i.exec(a)?.[1] ?? "0", 10)
        const nb = parseInt(/-(\d+)\.png$/i.exec(b)?.[1] ?? "0", 10)
        return na - nb
      })

    const chunks: string[] = []
    for (const f of pngs) {
      const imgPath = join(dir, f)
      const out = execFileSync("tesseract", [imgPath, "stdout", "-l", "eng"], {
        encoding: "utf-8",
        maxBuffer: 16 * 1024 * 1024,
      })
      const t = out.trim()
      if (t) chunks.push(t)
    }
    return chunks.length ? chunks.join("\n\n---\n\n") : null
  } catch {
    return null
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
}

async function extractTextWithPdfParse(buf: Buffer): Promise<string> {
  // Loaded on demand: it needs a native canvas package that the web build does not include.
  const { PDFParse } = await import("pdf-parse")
  const parser = new PDFParse({ data: buf })
  try {
    const result = await parser.getText()
    return result.text?.trim() ?? ""
  } finally {
    await parser.destroy()
  }
}

/**
 * Poppler `pdftotext` sometimes extracts more (or different) text than pdf.js for the same file.
 * Returns null if `pdftotext` is not on PATH or fails.
 */
export function tryPdftotextFromBuffer(buf: Buffer): string | null {
  const dir = mkdtempSync(join(tmpdir(), "compendium-pdftotext-"))
  const pdfPath = join(dir, "in.pdf")
  try {
    writeFileSync(pdfPath, buf)
    const out = execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", pdfPath, "-"], {
      encoding: "utf-8",
      maxBuffer: 64 * 1024 * 1024,
    })
    return out.trim() || null
  } catch {
    return null
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
}

export type ExtractPdfOptions = {
  /** When set, Microsoft MarkItDown reads this path directly (same as the CLI). */
  filePath?: string
}

type PdfCandidateSource = "markitdown" | "pymupdf" | "pdf-parse" | "pdftotext" | "tesseract"

function pickBestPdfCandidate(candidates: { text: string; source: PdfCandidateSource }[]): {
  text: string
  source: PdfCandidateSource
  score: number
} {
  let best = candidates[0] ?? { text: "", source: "pdf-parse" as const }
  let bestScore = scoreForPicking(best.text)
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i]!
    const s = scoreForPicking(c.text)
    if (s > bestScore) {
      best = c
      bestScore = s
    }
  }
  return { ...best, score: bestScore }
}

/**
 * Markdown body for a PDF (no leading `#` title). Tries **Microsoft MarkItDown**, **PyMuPDF**,
 * **pdf-parse**, Poppler **pdftotext**, then optional Tesseract OCR; picks the richest result.
 */
export async function extractPdfToMarkdownBody(
  buf: Buffer,
  options?: ExtractPdfOptions,
): Promise<string> {
  const candidates: { text: string; source: PdfCandidateSource }[] = []

  const md =
    options?.filePath != null && options.filePath.length > 0
      ? runMarkitdownOnFile(options.filePath)
      : runMarkitdownOnBuffer(buf, ".pdf")
  if (md) candidates.push({ text: md, source: "markitdown" })

  const pym =
    options?.filePath != null && options.filePath.length > 0
      ? runPyMuPdfExtractFile(options.filePath)
      : runPyMuPdfExtractBuffer(buf)
  if (pym) candidates.push({ text: pym, source: "pymupdf" })

  const pdfParseText = await extractTextWithPdfParse(buf)
  candidates.push({ text: pdfParseText, source: "pdf-parse" })

  const pdft = tryPdftotextFromBuffer(buf)
  if (pdft) candidates.push({ text: pdft, source: "pdftotext" })

  let { text: rawText, score, source } = pickBestPdfCandidate(candidates)
  let text = stripPageLabelNoise(rawText)
  let usedOcr = false

  if (score < PDF_LOW_TEXT_THRESHOLD) {
    const ocrOut = tryTesseractOcrFromPdfBuffer(buf)
    if (ocrOut) {
      const ocrScore = scoreForPicking(ocrOut)
      if (ocrScore > score) {
        text = stripPageLabelNoise(ocrOut)
        score = meaningfulAlphanumericCount(text)
        source = "tesseract"
        usedOcr = true
      }
    }
  }

  const blocks: string[] = []
  if (usedOcr && score >= PDF_LOW_TEXT_THRESHOLD) {
    blocks.push(
      "> _Text produced with **Tesseract OCR** (`COMPENDIUM_PDF_OCR=1`, Poppler `pdftoppm` + `tesseract`). Proofread for OCR errors._",
      "",
    )
  } else if (score < PDF_LOW_TEXT_THRESHOLD) {
    const markitHint =
      source !== "markitdown" && source !== "pymupdf"
        ? " Install **[Microsoft MarkItDown](https://github.com/microsoft/markitdown)** (`pip install 'markitdown[all]'`) and put `markitdown` on your `PATH` (set `COMPENDIUM_MARKITDOWN_BIN` if needed). For cloud OCR/layout, set `COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT` and an Azure Document Intelligence API key per Microsoft’s docs."
        : ""
    const pymupdfHint =
      source !== "pymupdf"
        ? " **[PyMuPDF](https://pymupdf.readthedocs.io/)** (`pip install pymupdf` — included in the `pnpm run bootstrap` `.venv`): run CLI from repo root or set `COMPENDIUM_PYMUPDF_PYTHON` / `COMPENDIUM_PYMUPDF_SCRIPT`."
        : ""
    const ocrHint =
      process.env.COMPENDIUM_PDF_OCR !== "1"
        ? " For **scanned** PDFs, set **`COMPENDIUM_PDF_OCR=1`** in `.env` (requires `pdftoppm` + `tesseract` on PATH — `brew install poppler tesseract`), then re-ingest."
        : ocrToolsAvailable()
          ? " OCR ran but still little text — try raising **`COMPENDIUM_PDF_OCR_MAX_PAGES`** or improve scan quality."
          : " Install **`pdftoppm`** (Poppler) and **`tesseract`** so OCR can run."
    blocks.push(
      "> **Very little usable text from this PDF.** Often this means **scanned pages** (images), so extractors only see footers or page labels — not the article body." +
        markitHint +
        pymupdfHint +
        ocrHint +
        " You can also **OCR to searchable PDF** (`ocrmypdf input.pdf output.pdf`) or use Acrobat / Preview **Recognize Text**, then **re-ingest**.",
    )
    blocks.push("")
  }

  if (!text.trim()) {
    blocks.push("_No extractable text from MarkItDown, PyMuPDF, pdf-parse, pdftotext, or OCR._")
    return blocks.join("\n")
  }

  blocks.push(text)
  return blocks.join("\n")
}
