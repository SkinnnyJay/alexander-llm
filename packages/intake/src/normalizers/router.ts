import { fileURLToPath } from "node:url"
import { IngestProfileSchema } from "@alexander-llm/contracts"
import { FETCH_TIMEOUT_MS, PDF_EXTENSION } from "../constants"
import { normalizeLocalPath } from "./file-local"
import { toRawGistUrl } from "./gist"
import { extractPdfToMarkdownBody } from "./pdf-extract"
import { safeFetch } from "./safe-fetch"
import { assertSafeRemoteUrlAsync } from "./ssrf-guard"
import { normalizeUrl } from "./url"
import { extractYouTubeId, normalizeYouTube } from "./youtube"

export type IngestProfile =
  "auto" | "url" | "youtube" | "pdf" | "file" | "article" | "crawl" | "batch"

export interface NormalizeOptions {
  profile?: IngestProfile | undefined
  cwd?: string | undefined
}

function looksLikePath(uri: string): boolean {
  if (uri.startsWith("/")) return true
  if (uri.startsWith("./") || uri.startsWith("../")) return true
  if (/^[a-zA-Z]:[\\/]/.test(uri)) return true
  return false
}

function isHttp(uri: string): boolean {
  return uri.startsWith("http://") || uri.startsWith("https://")
}

async function normalizeRemotePdf(uri: string): Promise<string> {
  const res = await safeFetch(uri, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching PDF ${uri}`)
  const buf = Buffer.from(await res.arrayBuffer())
  const body = await extractPdfToMarkdownBody(buf)
  return [`# PDF (${uri})`, "", body].join("\n")
}

const { auto, youtube, pdf, file, url, article, crawl } = IngestProfileSchema.enum

function toLocalPath(uri: string): string {
  return uri.startsWith("file://") ? fileURLToPath(uri) : uri
}

function isYouTube(uri: string, profile: IngestProfile): boolean {
  if (profile === youtube) return true
  return profile === auto && isHttp(uri) && Boolean(extractYouTubeId(uri))
}

async function normalizeWebPage(uri: string, profile: IngestProfile): Promise<string> {
  const target = profile === article || profile === crawl ? uri : toRawGistUrl(uri)
  const [path = ""] = target.split("?")
  const mayBePdf = profile === auto || profile === url
  if (mayBePdf && path.toLowerCase().endsWith(PDF_EXTENSION)) return normalizeRemotePdf(target)
  return normalizeUrl(target)
}

export async function normalize(uri: string, options: NormalizeOptions = {}): Promise<string> {
  const profile = options.profile ?? auto
  const cwd = options.cwd ?? process.cwd()

  if (isYouTube(uri, profile)) {
    if (isHttp(uri)) await assertSafeRemoteUrlAsync(uri)
    return normalizeYouTube(uri)
  }
  if (profile === pdf && isHttp(uri)) return normalizeRemotePdf(uri)
  if (profile === pdf || profile === file) return normalizeLocalPath(toLocalPath(uri), cwd)
  if (isHttp(uri)) return normalizeWebPage(uri, profile)

  const path = toLocalPath(uri)
  if (looksLikePath(path)) return normalizeLocalPath(path, cwd)

  throw new Error(`No normalizer for input: ${uri}`)
}
