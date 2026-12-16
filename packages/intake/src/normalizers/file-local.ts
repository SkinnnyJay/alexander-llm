import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { basename, resolve } from "node:path"
import TurndownService from "turndown"
import { BYTES_PER_MIB, PDF_EXTENSION, UTF8 } from "../constants"
import { runMarkitdownOnFile } from "./markitdown-cli"
import { extractPdfToMarkdownBody } from "./pdf-extract"

const turndown = new TurndownService({ headingStyle: "atx" })

const MAX_PANDOC_MIB = 32
const TEXT_EXTENSIONS = [".md", ".txt", ".markdown"]
const HTML_EXTENSIONS = [".html", ".htm"]

function tryPandocMarkdown(filePath: string): string | null {
  try {
    return execFileSync("pandoc", [filePath, "-t", "markdown"], {
      encoding: UTF8,
      maxBuffer: MAX_PANDOC_MIB * BYTES_PER_MIB,
    }).trim()
  } catch {
    return null
  }
}

function pandocOrThrow(filePath: string, message: string): string {
  const markdown = tryPandocMarkdown(filePath)
  if (markdown) return markdown
  throw new Error(message)
}

function officeToMarkdown(abs: string): string {
  const markdown = runMarkitdownOnFile(abs)?.trim()
  if (markdown) return [`# ${basename(abs)}`, "", markdown].join("\n")
  return pandocOrThrow(
    abs,
    `Could not convert Office file (try: pip install 'markitdown[all]' and ensure markitdown is on PATH, or install pandoc): ${abs}`,
  )
}

export async function normalizeLocalPath(inputPath: string, cwd: string): Promise<string> {
  const abs = resolve(cwd, inputPath)
  if (!existsSync(abs)) {
    throw new Error(`File not found: ${abs}`)
  }
  const lower = abs.toLowerCase()
  const hasExtension = (extensions: string[]) => extensions.some((ext) => lower.endsWith(ext))

  if (hasExtension(TEXT_EXTENSIONS)) return readFileSync(abs, UTF8).trim()
  if (hasExtension(HTML_EXTENSIONS)) return turndown.turndown(readFileSync(abs, UTF8)).trim()
  if (lower.endsWith(PDF_EXTENSION)) {
    const body = await extractPdfToMarkdownBody(readFileSync(abs), { filePath: abs })
    return [`# PDF: ${abs}`, "", body].join("\n")
  }
  if (/\.(docx|pptx|ppt|xlsx|xls)$/i.test(abs)) return officeToMarkdown(abs)
  if (lower.endsWith(".epub")) {
    return pandocOrThrow(abs, "EPUB requires pandoc on PATH for conversion")
  }
  return pandocOrThrow(abs, `Unsupported file type for path: ${abs}`)
}
