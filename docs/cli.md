# CLI, scripts and configuration

Run everything from the repository root.

## CLI

`pnpm compendium <command>`. Add `--help` to any command for its options. The single-source `ingest` commands (`url`, `youtube`, `pdf`, `file`, `article`, `crawl`) accept `--json`.

| Command                                                                             | What it does                                                                                                                                                             |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ingest url <uri>`                                                                  | Any URL; detects YouTube, PDF and gist                                                                                                                                   |
| `ingest youtube <url>`                                                              | YouTube transcript                                                                                                                                                       |
| `ingest pdf <pathOrUrl>`                                                            | PDF from disk or https                                                                                                                                                   |
| `ingest file <path>`                                                                | Local file (EPUB needs Pandoc; Office needs MarkItDown or Pandoc)                                                                                                        |
| `ingest article <url>`, `ingest crawl <url>`                                        | Web page as Markdown, without gist or PDF detection (the two are aliases)                                                                                                |
| `ingest batch <dir>`                                                                | Every supported file in a directory                                                                                                                                      |
| `ingest inbox`                                                                      | Every supported file in `./inbox`, or in `-d <dir>`                                                                                                                      |
| `compile <sourceId> [pageKind]`                                                     | Build a wiki page. `pageKind` is `concept` (default), `entity`, `synthesis`, `notebook` or `run`                                                                         |
| `compile-batch`                                                                     | Compile every source listed in the inbox manifest, which `ingest inbox` and `ingest batch` add to. `--skip-skipped` leaves out duplicates; `-k <pageKind>` sets the kind |
| `search <query>`                                                                    | Search the vault                                                                                                                                                         |
| `answer -q <question>`                                                              | Answer from the vault. `--synthesis` also saves the answer to `wiki/syntheses/`                                                                                          |
| `verify -q <question> -a <answer>`                                                  | Check an answer against the vault                                                                                                                                        |
| `debate -q <question>`                                                              | Pro and con positions from the vault                                                                                                                                     |
| `research -c <yaml> -w <dir>`                                                       | Run a [LabWiki](labwiki.md) experiment                                                                                                                                   |
| `queue-compile <sourceId>`                                                          | Enqueue a compile job (needs Redis)                                                                                                                                      |
| `vault diff <from> <to>`                                                            | Diff two vault commits                                                                                                                                                   |
| `watchlist list`, `watchlist add -n <name> --queries <q1,q2>`, `watchlist run <id>` | Saved searches. `watchlist add --id <id>` updates one                                                                                                                    |
| `heal`                                                                              | Repair the vault skeleton                                                                                                                                                |
| `doctor`, `doctor --fix`                                                            | Check the environment. `--fix` also copies `.env.example` to `.env` if there is none, and creates the vault and its Git repository if there is no repository             |
| `onboard`                                                                           | Interactive setup. `--defaults` skips the prompts                                                                                                                        |

`search`, `answer`, `verify` and `debate` look for the whole query or question as one case-insensitive substring. A full-sentence question finds pages only if they contain that sentence, so use a word or phrase that appears in your pages.

## Web dashboard

```bash
pnpm setup:vault   # once
pnpm dev           # http://127.0.0.1:3000
```

The dashboard has search, vault activity and a commit graph on `/`, a file browser on `/vault` and a short LabWiki guide on `/research`. It reads the vault; ingest and compile from the CLI or MCP.

The web app does not read the root `.env` or `.env.local`. To change `VAULT_PATH` or other variables, export them in the shell or put them in `apps/web/.env.local`. Use an absolute `VAULT_PATH`, because a relative one is resolved from `apps/web`.

To expose the dashboard beyond your machine, see [Deploy and operations](deploy.md).

## Repository scripts

Script names follow `verb:target` (`setup:vault`, `check:licenses`, `build:web`); `test:*` groups the test variants.

| Script                                                                  | What it does                                                                                                       |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `pnpm run bootstrap`                                                    | Install, set up PDF tools, create the vault, type-check. Use `pnpm run`: `pnpm setup` is a pnpm command of its own |
| `pnpm setup:cli-tools`                                                  | Install MarkItDown and PyMuPDF into `.venv`; on macOS with Homebrew, also Poppler, Tesseract and Pandoc if missing |
| `pnpm setup:vault`                                                      | Create the vault                                                                                                   |
| `pnpm dev`, `pnpm build:web`, `pnpm start:web`, `pnpm start:web:public` | Web dashboard                                                                                                      |
| `pnpm mcp`                                                              | MCP server, for manual runs                                                                                        |
| `pnpm worker`                                                           | Compile worker (needs Redis)                                                                                       |
| `pnpm typecheck`, `pnpm lint`                                           | Check types and lint                                                                                               |
| `pnpm test`, `pnpm test:watch`                                          | Vitest                                                                                                             |
| `pnpm test:e2e`                                                         | Playwright (run `pnpm exec playwright install` first)                                                              |
| `pnpm test:e2e:cli`                                                     | Offline CLI test from ingest to answer                                                                             |
| `pnpm test:reset`                                                       | Delete everything in `.tmp/`                                                                                       |
| `pnpm smoke:labwiki`, `pnpm run:labwiki-fixture`                        | LabWiki checks (need Docker)                                                                                       |
| `pnpm backup:vault <dir>`                                               | Write a git bundle of the vault (see [Backup](#backup))                                                            |
| `pnpm bench:retrieval`                                                  | Time file search against Postgres FTS                                                                              |
| `pnpm check:licenses`, `pnpm baseline:lighthouse`                       | CI checks                                                                                                          |

## Configuration

Environment variables are documented in [`.env.example`](../.env.example). Models and prompts are set in [`compendium.config.yaml`](../compendium.config.yaml). If both API keys are set, set `COMP_LLM_PROVIDER`. A role with no `model` uses `gpt-4o-mini` on OpenAI and `claude-haiku-5-5` on Anthropic. `temperature` is not sent to `claude-haiku-5-5` or to other Claude models that reject it.

## Background compile worker

```bash
docker compose --profile worker up -d redis
echo 'REDIS_URL=redis://localhost:6379' >> .env.local
pnpm worker
pnpm compendium queue-compile <sourceId>   # in another terminal
```

## Scanned PDFs

```bash
brew install poppler tesseract      # macOS
echo 'COMPENDIUM_PDF_OCR=1' >> .env.local
pnpm compendium ingest file ./scanned.pdf
```

`COMPENDIUM_PDF_OCR_MAX_PAGES` limits the pages (default 100, maximum 500).

## Backup

```bash
pnpm backup:vault /absolute/path/to/backups
git clone /absolute/path/to/backups/vault-backup-<date>.bundle restored-vault   # restore
```

The directory must exist and defaults to `.`. A relative one is resolved from the directory the script runs in, which under `pnpm` is the repository root. The script reads `VAULT_PATH` from the shell only, not from `.env` files.
