import { sha256 } from "./hash"

const SOURCE_ID_CHARS = 12

export function contentToSourceId(content: string): string {
  return `src_${sha256(content).slice(0, SOURCE_ID_CHARS)}`
}

export function contentToContentHash(content: string): string {
  return sha256(content)
}
