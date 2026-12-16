import { MARKITDOWN } from "./markitdown-cli"
import { ocrEnabled, ocrToolsAvailable } from "./pdf-ocr"
import { PYMUPDF } from "./pymupdf-cli"

export const OCR_NOTICE =
  "> _Text produced with **Tesseract OCR** (`COMPENDIUM_PDF_OCR=1`, Poppler `pdftoppm` + `tesseract`). Proofread for OCR errors._"

function markitdownHint(source: string): string {
  if (source === MARKITDOWN || source === PYMUPDF) return ""
  return " Install **[Microsoft MarkItDown](https://github.com/microsoft/markitdown)** (`pip install 'markitdown[all]'`) and put `markitdown` on your `PATH` (set `COMPENDIUM_MARKITDOWN_BIN` if needed). For cloud OCR/layout, set `COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT` and an Azure Document Intelligence API key per Microsoft’s docs."
}

function pymupdfHint(source: string): string {
  if (source === PYMUPDF) return ""
  return " **[PyMuPDF](https://pymupdf.readthedocs.io/)** (`pip install pymupdf` — included in the `pnpm run bootstrap` `.venv`): run CLI from repo root or set `COMPENDIUM_PYMUPDF_PYTHON` / `COMPENDIUM_PYMUPDF_SCRIPT`."
}

function ocrHint(): string {
  if (!ocrEnabled()) {
    return " For **scanned** PDFs, set **`COMPENDIUM_PDF_OCR=1`** in `.env` (requires `pdftoppm` + `tesseract` on PATH — `brew install poppler tesseract`), then re-ingest."
  }
  return ocrToolsAvailable()
    ? " OCR ran but still little text — try raising **`COMPENDIUM_PDF_OCR_MAX_PAGES`** or improve scan quality."
    : " Install **`pdftoppm`** (Poppler) and **`tesseract`** so OCR can run."
}

/** Explains why a PDF yielded almost no text and what would help. */
export function lowTextNotice(source: string): string {
  return (
    "> **Very little usable text from this PDF.** Often this means **scanned pages** (images), so extractors only see footers or page labels — not the article body." +
    markitdownHint(source) +
    pymupdfHint(source) +
    ocrHint() +
    " You can also **OCR to searchable PDF** (`ocrmypdf input.pdf output.pdf`) or use Acrobat / Preview **Recognize Text**, then **re-ingest**."
  )
}
