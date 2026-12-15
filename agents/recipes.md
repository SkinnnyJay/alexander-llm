# Agent quick reference — CLI / MCP

From the **repo root**, run CLI commands as `pnpm compendium …` (see root `package.json` scripts and `docs/cli.md`). Below, `compendium` means the same subcommands whether you use the global-style binary or `pnpm compendium`.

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
| Compile one source | `compendium compile <sourceId>` | `compile` |
| Compile inbox/batch manifest | `compendium compile-batch` | — |
| Search | `compendium search <query>` | `search` |
| Answer | `compendium answer -q "..."` | `answer` |
| Verify answer | `compendium verify -q "..." -a "..."` | `verify_answer` |
| Debate | `compendium debate -q "..."` | `debate` |
| Watchlists | `compendium watchlist list\|add\|run` | — |
| Heal vault skeleton | `compendium heal` | `heal_vault` |
| LabWiki run | `compendium research -c research.yaml -w <workspace>` | `run_research` |
| Env / vault doctor | `compendium doctor` / `compendium doctor --fix` | — |
| Interactive setup | `compendium onboard` | — |
| Article vs crawl | Same HTML cleanup today — prefer `ingest url` unless you need the alias | `ingest_article` / `ingest_crawl` (aliases) |

**Offline honesty:** without `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`, `compile` is a raw→wiki passthrough (`mode=passthrough`) and `answer` returns vault excerpts. LabWiki `research` still needs Docker.
