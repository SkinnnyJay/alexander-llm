# Agent quick reference — CLI / MCP

From the **repo root**, run CLI commands as `pnpm compendium …` (see root `package.json` scripts and `README.md`). Below, `compendium` means the same subcommands whether you use the global-style binary or `pnpm compendium`.

| Intent | CLI | MCP tool |
|--------|-----|----------|
| Generic URL | `compendium ingest url <uri>` | `ingest_url` |
| YouTube | `compendium ingest youtube <url>` | `ingest_youtube` |
| PDF | `compendium ingest pdf <path-or-url>` | `ingest_pdf` |
| Local file | `compendium ingest file <path>` | `ingest_file` |
| Noisy article | `compendium ingest article <url>` | `ingest_article` |
| Crawl-style URL | `compendium ingest crawl <url>` | `ingest_crawl` |
| Directory batch | `compendium ingest batch <dir>` | `ingest_batch` |
| Default inbox folder | `compendium ingest inbox` (optional `-d <dir>`) | `ingest_batch` with `directory` |
| Compile | `compendium compile <sourceId>` | `compile` |
| Search | `compendium search <query>` | `search` |
| Answer | `compendium answer -q "..."` | `answer` |
| LabWiki run | `compendium research -c research.yaml -w <workspace>` | `run_research` |
