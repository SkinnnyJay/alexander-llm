import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { basename, resolve } from "node:path"
import TurndownService from "turndown"
import { runMarkitdownOnFile } from "./markitdown-cli"
import { extractPdfToMarkdownBody } from "./pdf-extract"

const turndown = new TurndownService({ headingStyle: "atx" })

function tryPandocMarkdown(filePath: string): string | null {
  try {
    return execFileSync("pandoc", [filePath, "-t", "markdown"], {
      encoding: "utf-8",
      maxBuffer: 32 * 1024 * 1024,
    }).trim()
  } catch {
    return null
  }
}

export async function normalizeLocalPath(inputPath: string, cwd: string): Promise<string> {
  const abs = resolve(cwd, inputPath)
  if (!existsSync(abs)) {
    throw new Error(`File not found: ${abs}`)
  }
  const lower = abs.toLowerCase()
  if (lower.endsWith(".md") || lower.endsWith(".txt") || lower.endsWith(".markdown")) {
    return readFileSync(abs, "utf-8").trim()
  }
  if (lower.endsWith(".html") || lower.endsWith(".htm")) {
    const html = readFileSync(abs, "utf-8")
    return turndown.turndown(html).trim()
  }
  if (lower.endsWith(".pdf")) {
    const buf = readFileSync(abs)
    const body = await extractPdfToMarkdownBody(buf, { filePath: abs })
    return [`# PDF: ${abs}`, "", body].join("\n")
  }

  if (/\.(docx|pptx|ppt|xlsx|xls)$/i.test(abs)) {
    const md = runMarkitdownOnFile(abs)
    if (md?.trim()) {
      return [`# ${basename(abs)}`, "", md.trim()].join("\n")
    }
    const pandoc = tryPandocMarkdown(abs)
    if (pandoc) return pandoc
    throw new Error(
      `Could not convert Office file (try: pip install 'markitdown[all]' and ensure markitdown is on PATH, or install pandoc): ${abs}`,
    )
  }

  if (lower.endsWith(".epub")) {
    const md = tryPandocMarkdown(abs)
    if (md) return md
    throw new Error("EPUB requires pandoc on PATH for conversion")
  }
  const pandoc = tryPandocMarkdown(abs)
  if (pandoc) return pandoc
  throw new Error(`Unsupported file type for path: ${abs}`)
}
