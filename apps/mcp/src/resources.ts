import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import type { Ports } from "./di"
import { mcpRequest } from "./results"

interface VaultResource {
  name: string
  pageId: string
  vaultPath: string
  description: string
  mimeType: string
}

const RESOURCES: VaultResource[] = [
  {
    name: "vault_index",
    pageId: "index",
    vaultPath: "system/index.md",
    description: "Compiled page index (system/index.md)",
    mimeType: "text/markdown",
  },
  {
    name: "vault_journal",
    pageId: "journal",
    vaultPath: "system/journal.jsonl",
    description: "Append-only journal (NDJSON)",
    mimeType: "application/x-ndjson",
  },
]

export function registerResources(server: McpServer, p: Ports): void {
  for (const { name, pageId, vaultPath, description, mimeType } of RESOURCES) {
    const uri = `vault://${vaultPath}`
    server.registerResource(name, uri, { description, mimeType }, async () => {
      const r = await p.vault.readPage(mcpRequest({ pageId, vaultPath }))
      const content = r.ok
        ? { uri, mimeType, text: r.data.content }
        : { uri, mimeType: "text/plain", text: r.error.message }
      return { contents: [content] }
    })
  }
}
