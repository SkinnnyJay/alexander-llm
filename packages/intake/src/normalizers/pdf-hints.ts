import { MARKITDOWN } from "./markitdown-cli"
import { ocrEnabled, ocrToolsAvailable } from "./pdf-ocr"
import { PYMUPDF } from "./pymupdf-cli"

export const OCR_NOTICE =
  "> _Text produced with Tesseract OCR. Proofread it for recognition errors._"

function installHint(source: string): string {
  if (source === MARKITDOWN || source === PYMUPDF) return ""
  return " Installing MarkItDown (`pip install 'markitdown[all]'`) or PyMuPDF (`pnpm run bootstrap` sets it up in `.venv`) can extract more."
}

function ocrHint(): string {
  if (!ocrEnabled()) {
    return " If the PDF is scanned, set `COMPENDIUM_PDF_OCR=1` in `.env.local` (needs `pdftoppm` and `tesseract` on PATH) and ingest it again."
  }
  return ocrToolsAvailable()
    ? " OCR ran and still found little text. Try a higher `COMPENDIUM_PDF_OCR_MAX_PAGES` or a better scan."
    : " OCR is on, but `pdftoppm` or `tesseract` is missing from PATH."
}

/** Explains why a PDF yielded almost no text and what would help. */
export function lowTextNotice(source: string): string {
  return `> Very little text could be extracted from this PDF.${installHint(source)}${ocrHint()}`
}
