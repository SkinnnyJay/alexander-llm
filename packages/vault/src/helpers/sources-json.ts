import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { SYSTEM_DIR, UTF8 } from "../constants"

const SOURCES_FILE = "sources.json"

export interface SourceEntry {
  contentHash: string
  rawPath: string
  uri: string
  createdAt: string
}

export function readSourcesJson(vaultPath: string): Record<string, SourceEntry> {
  const filePath = join(vaultPath, SYSTEM_DIR, SOURCES_FILE)
  if (!existsSync(filePath)) return {}
  return JSON.parse(readFileSync(filePath, UTF8)) as Record<string, SourceEntry>
}

export function writeSourcesJson(vaultPath: string, sources: Record<string, SourceEntry>): void {
  const filePath = join(vaultPath, SYSTEM_DIR, SOURCES_FILE)
  writeFileSync(filePath, JSON.stringify(sources, null, 2))
}
