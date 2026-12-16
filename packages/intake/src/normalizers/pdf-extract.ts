import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { BYTES_PER_MIB, PDF_EXTENSION, TEMP_PDF_NAME, UTF8 } from "../constants"
import { withTempDir } from "../helpers/temp-dir"
import { MARKITDOWN, runMarkitdownOnBuffer, runMarkitdownOnFile } from "./markitdown-cli"
import { lowTextNotice, OCR_NOTICE } from "./pdf-hints"
import { TESSERACT, tryTesseractOcrFromPdfBuffer } from "./pdf-ocr"
import {
  meaningfulAlphanumericCount,
  PDF_LOW_TEXT_THRESHOLD,
  scoreForPicking,
  stripPageLabelNoise,
} from "./pdf-text"
import { PYMUPDF, runPyMuPdfExtractBuffer, runPyMuPdfExtractFile } from "./pymupdf-cli"

export { tryTesseractOcrFromPdfBuffer } from "./pdf-ocr"
export {
  meaningfulAlphanumericCount,
  PDF_LOW_TEXT_THRESHOLD,
  stripPageLabelNoise,
} from "./pdf-text"

const PDF_PARSE = "pdf-parse"
const MAX_PDFTOTEXT_MIB = 64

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
  return withTempDir("compendium-pdftotext-", (dir) => {
    const pdfPath = join(dir, TEMP_PDF_NAME)
    try {
      writeFileSync(pdfPath, buf)
      const out = execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", pdfPath, "-"], {
        encoding: UTF8,
        maxBuffer: MAX_PDFTOTEXT_MIB * BYTES_PER_MIB,
      })
      return out.trim() || null
    } catch {
      return null
    }
  })
}

export type ExtractPdfOptions = {
  /** When set, Microsoft MarkItDown reads this path directly (same as the CLI). */
  filePath?: string
}

type PdfCandidateSource =
  typeof MARKITDOWN | typeof PYMUPDF | typeof PDF_PARSE | "pdftotext" | typeof TESSERACT

interface Candidate {
  text: string
  source: PdfCandidateSource
}

type Scored = Candidate & { score: number }

async function collectCandidates(buf: Buffer, filePath: string | undefined): Promise<Candidate[]> {
  const candidates: Candidate[] = []
  const markitdown = filePath
    ? runMarkitdownOnFile(filePath)
    : runMarkitdownOnBuffer(buf, PDF_EXTENSION)
  if (markitdown) candidates.push({ text: markitdown, source: MARKITDOWN })

  const pymupdf = filePath ? runPyMuPdfExtractFile(filePath) : runPyMuPdfExtractBuffer(buf)
  if (pymupdf) candidates.push({ text: pymupdf, source: PYMUPDF })

  candidates.push({ text: await extractTextWithPdfParse(buf), source: PDF_PARSE })

  const pdftotext = tryPdftotextFromBuffer(buf)
  if (pdftotext) candidates.push({ text: pdftotext, source: "pdftotext" })
  return candidates
}

function pickBestPdfCandidate(candidates: Candidate[]): Scored {
  const [first = { text: "", source: PDF_PARSE }, ...rest] = candidates
  let best: Scored = { ...first, score: scoreForPicking(first.text) }
  for (const candidate of rest) {
    const score = scoreForPicking(candidate.text)
    if (score > best.score) best = { ...candidate, score }
  }
  return best
}

/** Replaces a text-poor result with OCR output when OCR reads more. */
function applyOcr(buf: Buffer, best: Scored): Scored & { usedOcr: boolean } {
  const unchanged = { ...best, text: stripPageLabelNoise(best.text), usedOcr: false }
  if (best.score >= PDF_LOW_TEXT_THRESHOLD) return unchanged
  const ocr = tryTesseractOcrFromPdfBuffer(buf)
  if (!ocr || scoreForPicking(ocr) <= best.score) return unchanged
  const text = stripPageLabelNoise(ocr)
  return { text, score: meaningfulAlphanumericCount(text), source: TESSERACT, usedOcr: true }
}

/**
 * Markdown body for a PDF (no leading `#` title). Tries **Microsoft MarkItDown**, **PyMuPDF**,
 * **pdf-parse**, Poppler **pdftotext**, then optional Tesseract OCR; picks the richest result.
 */
export async function extractPdfToMarkdownBody(
  buf: Buffer,
  options?: ExtractPdfOptions,
): Promise<string> {
  const candidates = await collectCandidates(buf, options?.filePath)
  const { text, score, source, usedOcr } = applyOcr(buf, pickBestPdfCandidate(candidates))

  const blocks: string[] = []
  if (usedOcr && score >= PDF_LOW_TEXT_THRESHOLD) {
    blocks.push(OCR_NOTICE, "")
  } else if (score < PDF_LOW_TEXT_THRESHOLD) {
    blocks.push(lowTextNotice(source), "")
  }

  blocks.push(
    text.trim()
      ? text
      : "_No extractable text from MarkItDown, PyMuPDF, pdf-parse, pdftotext, or OCR._",
  )
  return blocks.join("\n")
}
