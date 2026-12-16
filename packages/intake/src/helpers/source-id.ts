import { sha256 } from "./hash"

export function contentToSourceId(content: string): string {
  return `src_${sha256(content).slice(0, 12)}`
}

export function contentToContentHash(content: string): string {
  return sha256(content)
}
