# CLI, scripts and configuration

Run everything from the repository root.

## CLI

`pnpm compendium <command>`. Add `--help` to any command for its options.

| Command | What it does |
|---------|--------------|
| `ingest url <uri>` | Any URL; detects YouTube, PDF and gist |
| `ingest youtube <url>` | YouTube transcript |
| `ingest pdf <pathOrUrl>` | PDF from disk or https |
| `ingest file <path>` | Local file (EPUB needs Pandoc; Office needs MarkItDown or Pandoc) |
| `ingest article <url>`, `ingest crawl <url>` | Web page as Markdown, without gist or PDF detection (the two are aliases) |
| `ingest batch <dir>` | Every supported file in a directory |
| `ingest inbox` | Every file in `./inbox` |
| `compile <sourceId> [pageKind]` | Build a wiki page |
| `compile-batch` | Compile everything in the last inbox or batch ingest |
| `search <query>` | Search the vault |
| `answer -q <question>` | Answer from the vault |
| `verify -q <question> -a <answer>` | Check an answer against the vault |
| `debate -q <question>` | Pro and con positions from the vault |
| `research -c <yaml> -w <dir>` | Run a [LabWiki](labwiki.md) experiment |
| `queue-compile <sourceId>` | Enqueue a compile job (needs Redis) |
| `vault diff <from> <to>` | Diff two vault commits |
| `watchlist list`, `watchlist add`, `watchlist run <id>` | Saved searches |
| `heal` | Repair the vault skeleton |
| `doctor`, `doctor --fix` | Check the environment |
| `onboard` | Interactive setup |

## Repository scripts

| Script | What it does |
|--------|--------------|
| `pnpm run bootstrap` | Install, set up PDF tools, create the vault, build. Use `pnpm run`: `pnpm setup` is a pnpm command of its own |
| `pnpm setup:cli-tools` | Install MarkItDown and PyMuPDF into `.venv` |
| `pnpm setup:vault` | Create the vault |
| `pnpm dev`, `pnpm build:web`, `pnpm start:web`, `pnpm start:web:public` | Web dashboard |
| `pnpm mcp` | MCP server, for manual runs |
| `pnpm worker` | Compile worker (needs Redis) |
| `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm build:all` | Build and check |
| `pnpm test`, `pnpm test:watch` | Vitest |
| `pnpm test:e2e` | Playwright (run `pnpm exec playwright install` first) |
| `pnpm test:e2e:cli` | Offline CLI test from ingest to answer |
| `pnpm test:reset` | Delete everything in `.tmp/` |
| `pnpm smoke:labwiki`, `pnpm docker:labwiki-fixture` | LabWiki checks (need Docker) |
| `pnpm backup:vault` | Write a git bundle of the vault |
| `pnpm bench:retrieval` | Time file search against Postgres FTS |
| `pnpm licenses:check`, `pnpm lighthouse:baseline` | CI checks |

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
pnpm backup:vault
git clone vault-backup-<date>.bundle restored-vault   # restore
```
