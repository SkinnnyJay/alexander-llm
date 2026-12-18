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

Keep local files inside the server's working directory: the tools reject paths outside it, including through symbolic links (see [SECURITY.md](../SECURITY.md)). It also reads `.env` and `.env.local` from there, so set the working directory to the repository if your client allows it.

## Use with Claude Code and Codex

Register the same stdio command in either client. Replace `/path/to/alexander-llm` with the repository path.

Claude Code reads the JSON above from a project `.mcp.json`, or you can add it from the shell:

```sh
claude mcp add compendium --env VAULT_PATH=/path/to/alexander-llm/labwiki/vault -- node /path/to/alexander-llm/apps/mcp/bin/mcp.cjs
```

Codex stores servers in `~/.codex/config.toml`. `codex mcp add` writes the entry:

```sh
codex mcp add compendium --env VAULT_PATH=/path/to/alexander-llm/labwiki/vault -- node /path/to/alexander-llm/apps/mcp/bin/mcp.cjs
codex mcp list
```

The equivalent entry, if you prefer to edit the file:

```toml
[mcp_servers.compendium]
command = "node"
args = ["/path/to/alexander-llm/apps/mcp/bin/mcp.cjs"]

[mcp_servers.compendium.env]
VAULT_PATH = "/path/to/alexander-llm/labwiki/vault"
```

## Tools

| Tool                                                        | Arguments                                                     | Purpose                                         |
| ----------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------- |
| `ingest_url`, `ingest_youtube`, `ingest_pdf`, `ingest_file` | `uri`                                                         | Ingest a source                                 |
| `ingest_article`, `ingest_crawl`                            | `uri`                                                         | Ingest a web page without gist or PDF detection |
| `ingest_batch`                                              | `directory`                                                   | Ingest every supported file in a directory      |
| `compile`                                                   | `sourceId`, `pageKind` (optional)                             | Compile a source into a wiki page               |
| `search`                                                    | `query`, `limit` (optional, up to 50)                         | Search the vault                                |
| `answer`                                                    | `question`, `writeSynthesis` (optional)                       | Answer from the vault                           |
| `verify_answer`                                             | `question`, `answer`                                          | Check an answer against the vault               |
| `debate`                                                    | `question`                                                    | Pro and con positions from the vault            |
| `heal_vault`                                                | none                                                          | Repair the vault skeleton                       |
| `run_research`                                              | `researchYamlPath`, `hostWorkspace`, `dockerImage` (optional) | Run a [LabWiki](labwiki.md) experiment          |

Resources: `vault://system/index.md` and `vault://system/journal.jsonl`.

A CLI to MCP map for agents is in [`agents/recipes.md`](../agents/recipes.md).
