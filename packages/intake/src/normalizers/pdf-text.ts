/** Page labels like "-- 12 of 36 --" (common in scanned PDFs with minimal text). */
const PAGE_LABEL_LINE = /^\s*--\s*\d+\s+of\s+\d+\s+--\s*$/i

/** Below this (after stripping page-label lines), we treat the PDF as text-poor / likely scanned. */
export const PDF_LOW_TEXT_THRESHOLD = 250

function withoutPageLabels(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => !PAGE_LABEL_LINE.test(line.trim()))
    .join("\n")
}

export function meaningfulAlphanumericCount(text: string): number {
  return withoutPageLabels(text).replace(/[^a-zA-Z0-9]/g, "").length
}

/** Remove page-marker lines and collapse excessive blank lines (cleaner raw markdown in vault). */
export function stripPageLabelNoise(text: string): string {
  return withoutPageLabels(text)
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

export function scoreForPicking(text: string): number {
  return meaningfulAlphanumericCount(stripPageLabelNoise(text))
}
