// Package "main" points at a CJS build; use ESM entry under Vitest/Node ESM.
import { YoutubeTranscript } from "youtube-transcript/dist/youtube-transcript.esm.js"

export function extractYouTubeId(input: string): string | null {
  try {
    const u = new URL(input)
    if (u.hostname === "youtu.be") {
      const id = u.pathname.replace(/^\//, "").split("/")[0]
      return id ?? null
    }
    if (u.hostname.includes("youtube.com")) {
      const v = u.searchParams.get("v")
      if (v) return v
      const m = u.pathname.match(/\/shorts\/([^/]+)/)
      if (m?.[1]) return m[1]!
      const e = u.pathname.match(/\/embed\/([^/]+)/)
      if (e?.[1]) return e[1]!
    }
  } catch {
    return null
  }
  return null
}

export async function normalizeYouTube(url: string): Promise<string> {
  const id = extractYouTubeId(url)
  if (!id) throw new Error(`Could not parse YouTube video id from: ${url}`)
  const chunks = await YoutubeTranscript.fetchTranscript(id)
  const text = chunks.map((c) => c.text).join(" ")
  return [`# YouTube transcript (${id})`, "", `Source: ${url}`, "", text].join("\n")
}
