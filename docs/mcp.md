# MCP server

The server speaks MCP over stdio. Start it with Node directly, because `pnpm` prints a banner to stdout that breaks the protocol.

```json
{
  "mcpServers": {
    "compendium": {
      "command": "node",
      "args": ["/path/to/alexander-llm/apps/mcp/bin/mcp.cjs"],
      "env": { "VAULT_PATH": "/path/to/alexander-llm/labwiki/vault" }
    }
  }
}
```

Local file paths passed to the tools must be inside the server's working directory. It also reads `.env` and `.env.local` from there, so set the working directory to the repository if your client allows it.

## Tools

| Tool | Purpose |
|------|---------|
| `ingest_url`, `ingest_youtube`, `ingest_pdf`, `ingest_file` | Ingest a source |
| `ingest_article`, `ingest_crawl`, `ingest_batch` | Ingest a web page without gist or PDF detection, or a directory |
| `compile` | Compile a source into a wiki page |
| `search`, `answer` | Query the vault |
| `verify_answer`, `debate` | Check or debate an answer |
| `heal_vault` | Repair the vault skeleton |
| `run_research` | Run a LabWiki experiment |

Resources: `vault://system/index.md` and `vault://system/journal.jsonl`.

A CLI to MCP map for agents is in [`agents/recipes.md`](../agents/recipes.md).
