import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export interface SourceEntry {
  contentHash: string
  rawPath: string
  uri: string
  createdAt: string
}

export function readSourcesJson(vaultPath: string): Record<string, SourceEntry> {
  const filePath = join(vaultPath, "system", "sources.json")
  if (!existsSync(filePath)) return {}
  return JSON.parse(readFileSync(filePath, "utf-8")) as Record<string, SourceEntry>
}

export function writeSourcesJson(vaultPath: string, sources: Record<string, SourceEntry>): void {
  const filePath = join(vaultPath, "system", "sources.json")
  writeFileSync(filePath, JSON.stringify(sources, null, 2))
}
