# Agent quick reference: CLI and MCP

From the repo root, run CLI commands as `pnpm compendium …`; `compendium` below means that. Options are in [`docs/cli.md`](../docs/cli.md), MCP arguments in [`docs/mcp.md`](../docs/mcp.md).

| Intent                             | CLI                                                                 | MCP tool                           |
| ---------------------------------- | ------------------------------------------------------------------- | ---------------------------------- |
| Generic URL                        | `compendium ingest url <uri>`                                       | `ingest_url`                       |
| YouTube                            | `compendium ingest youtube <url>`                                   | `ingest_youtube`                   |
| PDF                                | `compendium ingest pdf <path-or-url>`                               | `ingest_pdf`                       |
| Local file                         | `compendium ingest file <path>`                                     | `ingest_file`                      |
| Web page, no gist or PDF detection | `compendium ingest article <url>` or `ingest crawl <url>` (aliases) | `ingest_article` or `ingest_crawl` |
| Directory batch                    | `compendium ingest batch <dir>`                                     | `ingest_batch`                     |
| Default inbox folder               | `compendium ingest inbox` (optional `-d <dir>`)                     | `ingest_batch` with `directory`    |
| Compile one source                 | `compendium compile <sourceId>`                                     | `compile`                          |
| Compile inbox/batch manifest       | `compendium compile-batch`                                          | none                               |
| Search                             | `compendium search <query>`                                         | `search`                           |
| Answer                             | `compendium answer -q "..."`                                        | `answer`                           |
| Verify answer                      | `compendium verify -q "..." -a "..."`                               | `verify_answer`                    |
| Debate                             | `compendium debate -q "..."`                                        | `debate`                           |
| Watchlists                         | `compendium watchlist list\|add\|run`                               | none                               |
| Heal vault skeleton                | `compendium heal`                                                   | `heal_vault`                       |
| LabWiki run                        | `compendium research -c research.yaml -w <workspace>`               | `run_research`                     |
| Env / vault doctor                 | `compendium doctor` / `compendium doctor --fix`                     | none                               |
| Interactive setup                  | `compendium onboard`                                                | none                               |

**Without LLM keys** (`OPENAI_API_KEY` / `ANTHROPIC_API_KEY`), `compile` copies raw to wiki (`mode=passthrough`), `answer` returns vault excerpts, and `verify` and `debate` use term matching. LabWiki `research` needs Docker.

`search`, `answer`, `verify` and `debate` match the whole query or question as one substring, so pass a word or phrase that appears in the pages.
