import { fileURLToPath } from "url"
import { normalizeUrl } from "./url"
import { toRawGistUrl } from "./gist"
import { extractYouTubeId, normalizeYouTube } from "./youtube"
import { normalizeLocalPath } from "./file-local"
import { extractPdfToMarkdownBody } from "./pdf-extract"
import { assertSafeRemoteUrlAsync } from "./ssrf-guard"

import { FETCH_TIMEOUT_MS } from "../constants"

export type IngestProfile =
  | "auto"
  | "url"
  | "youtube"
  | "pdf"
  | "file"
  | "article"
  | "crawl"
  | "batch"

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
  const res = await fetch(uri, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching PDF ${uri}`)
  const buf = Buffer.from(await res.arrayBuffer())
  const body = await extractPdfToMarkdownBody(buf)
  return [`# PDF (${uri})`, "", body].join("\n")
}

export async function normalize(uri: string, options: NormalizeOptions = {}): Promise<string> {
  const profile = options.profile ?? "auto"
  const cwd = options.cwd ?? process.cwd()

  if (profile === "youtube" || (profile === "auto" && isHttp(uri) && extractYouTubeId(uri))) {
    if (isHttp(uri)) await assertSafeRemoteUrlAsync(uri)
    return normalizeYouTube(uri)
  }

  if (profile === "pdf") {
    if (isHttp(uri)) {
      await assertSafeRemoteUrlAsync(uri)
      return normalizeRemotePdf(uri)
    }
    const p = uri.startsWith("file://") ? fileURLToPath(uri) : uri
    return normalizeLocalPath(p, cwd)
  }

  if (profile === "file") {
    const p = uri.startsWith("file://") ? fileURLToPath(uri) : uri
    return normalizeLocalPath(p, cwd)
  }

  if (!isHttp(uri)) {
    const p = uri.startsWith("file://") ? fileURLToPath(uri) : uri
    if (looksLikePath(p)) {
      return normalizeLocalPath(p, cwd)
    }
  }

  if (isHttp(uri)) {
    await assertSafeRemoteUrlAsync(uri)
    let u = uri
    if (profile !== "article" && profile !== "crawl") {
      u = toRawGistUrl(uri)
    }
    if (u !== uri) await assertSafeRemoteUrlAsync(u)
    const pathPart = u.split("?")[0]!.toLowerCase()
    if ((profile === "auto" || profile === "url") && pathPart.endsWith(".pdf")) {
      return normalizeRemotePdf(u)
    }
    const crawl = profile === "article" || profile === "crawl"
    return normalizeUrl(u, crawl)
  }

  throw new Error(`No normalizer for input: ${uri}`)
}
