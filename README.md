# alexander-llm — Compendium + LabWiki

Monorepo for a **git-backed vault** (markdown truth), **LLM-assisted compile and Q&A**, and an optional **LabWiki** loop (Docker → metric → judge → wiki on a branch).

## Requirements

- Node **≥ 22**, pnpm **≥ 9**
- Docker (for LabWiki / `research` command)
- Optional: `OPENAI_API_KEY` and/or `ANTHROPIC_API_KEY` (if both are set, **`COMP_LLM_PROVIDER`** is required: `openai` or `anthropic`)

## Quick start

```bash
# 1. Install (Node 24 recommended; see .nvmrc)
pnpm install
cp .env.example .env.local

# 2. Doctor + vault
pnpm compendium doctor
pnpm setup:vault             # or `pnpm setup` for MarkItDown/.venv + vault
# Interactive: pnpm compendium onboard

# 3. Run
pnpm dev                     # http://127.0.0.1:3000 (loopback by default)
pnpm test
pnpm test:e2e:cli            # offline spine (no LLM keys)
```

**First useful commands:**

```bash
pnpm compendium ingest file ./README.md
pnpm compendium compile <sourceId>   # printed by ingest
pnpm compendium search "query"
pnpm compendium answer -q "what is this repo?"
```

Legal: MIT (`LICENSE`). Security model: [`SECURITY.md`](SECURITY.md). Architecture: [`docs/architecture.md`](docs/architecture.md).

## Scripts (run from repo root)

Use these instead of long `pnpm --filter …` invocations.

| Script | What it runs |
|--------|----------------|
| `pnpm compendium <args…>` | Compendium CLI (`ingest`, `compile`, `search`, `answer`, `research`, …) — pnpm forwards extra args to the script |
| `pnpm dev` | Next.js dev server (Turbopack) → http://localhost:3000 |
| `pnpm dev:web` | Same as `pnpm dev` (kept for explicit naming) |
| `pnpm build:web` | Next.js production build |
| `pnpm start:web` | Next.js production server (after `build:web`) |
| `pnpm lint:web` | ESLint for `apps/web` |
| `pnpm mcp` | MCP stdio server (`compendium-mcp`) for Cursor / other IDEs |
| `pnpm build` | TypeScript project references (`packages/*`, `apps/cli`, …) |
| `pnpm build:all` | `build` then `build:web` |
| `pnpm setup` | Full bootstrap (`install`, **CLI tools** → MarkItDown `.venv`, optional Homebrew `poppler`/`pandoc`, `setup:vault`, `build`) |
| `pnpm setup:cli-tools` | Re-run only ingest CLIs (MarkItDown venv, `git` check, macOS Homebrew helpers) |
| `pnpm setup:vault` | Init vault git repo + skeleton under `VAULT_PATH` |
| `pnpm test` / `pnpm test:watch` | Vitest |
| `pnpm test:reset` | Clear `.tmp` / retrieval sqlite scratch |
| `pnpm test:e2e` | Playwright smoke (install browsers once: `pnpm exec playwright install`) — chromium, firefox, webkit |
| `pnpm test:e2e:cli` | CLI spine: temp vault → ingest file → compile → answer (offline / no LLM keys) |
| `pnpm lighthouse:baseline` | Lighthouse desktop baseline → `docs/perf-baseline.md` (server must be up) |
| `pnpm smoke:labwiki` | LabWiki end-to-end against `fixtures/labwiki-mini-repo` (Docker + vault) |
| `pnpm worker` | Start BullMQ worker (requires `REDIS_URL`) |
| `pnpm backup:vault` | Git bundle backup of the vault |
| `pnpm docker:labwiki-fixture` | Print metric from compose fixture (sanity check Docker) |

**CLI examples:**

```bash
pnpm compendium ingest url "https://example.com"
pnpm compendium compile <sourceId>
pnpm compendium search "query"
pnpm compendium ingest inbox
pnpm compendium answer -q "What did we ingest?"
pnpm compendium debate -q "Is X better than Y?"
pnpm compendium watchlist add --name "ML" --queries "machine learning,neural nets"
pnpm compendium watchlist list
pnpm compendium watchlist run wl_abc123
pnpm compendium heal
```

(With **npm**, use `npm run compendium -- ingest url "…"` so arguments reach the script.)

**Web** — load `.env` / `.env.local` from the repo root when you start from root (`pnpm dev` cwd is still `apps/web`; Next loads env from `apps/web` by default). Easiest: create `apps/web/.env.local` with `VAULT_PATH=../labwiki/vault` or run with `VAULT_PATH=$PWD/labwiki/vault pnpm dev`.

**MCP** — point your client at `pnpm mcp` (stdio). Tools: `ingest_url`, `ingest_youtube`, `ingest_pdf`, `ingest_file`, `ingest_article`, `ingest_crawl`, `ingest_batch`, `compile`, `search`, `answer`, `run_research`. Resources: `vault://system/index.md`, `vault://system/journal.jsonl`.

**Inbox** — drop PDFs and other files under repo-root `inbox/`, then run `pnpm compendium ingest inbox` (or `ingest batch <dir>`).

### PDFs and batch folders (`.tmp/PDFS`, `inbox/`, …)

1. **Ingest** turns each file into **`raw/src_<id>.md`** in the vault (not wiki pages yet). Batch walks **subfolders** up to 12 levels deep. Supported extensions include `.pdf`, `.md`, `.html`, `.htm`, `.txt`, `.epub`, `.docx`, `.pptx`, `.ppt`, `.xlsx`, `.xls` (plus pandoc-backed types when pandoc is installed).
2. **Microsoft MarkItDown** + **PyMuPDF** — MarkItDown is the **Python** CLI ([`microsoft/markitdown`](https://github.com/microsoft/markitdown)); **PyMuPDF** ([`pymupdf`](https://pymupdf.readthedocs.io/)) runs `scripts/pymupdf_extract.py` for another PDF → text/markdown pass. `pnpm setup` installs both into **`.venv`**. Ingest picks the **richest** result among MarkItDown, PyMuPDF, `pdf-parse`, and Poppler `pdftotext`. Optional **Azure Document Intelligence**: `COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT`. Disable paths with `COMPENDIUM_MARKITDOWN=0` / `COMPENDIUM_PYMUPDF=0`. **Scanned PDFs:** **`COMPENDIUM_PDF_OCR=1`** (`pdftoppm` + `tesseract`). Re-ingest after changing env. Details also land in **`system/inbox-manifest.json`** in the vault.
3. **Compile** builds wiki concept pages: `pnpm compendium compile <sourceId>` (use the `src_…` id printed after ingest, or list keys in `vault/system/sources.json`).
4. **Web dashboard** search includes **`wiki/`** and **`raw/`** once content is there; it does not list every ingested file as cards — use search, git activity, or open `raw/` / `wiki/concepts/` in the vault on disk.

Example:

```bash
pnpm compendium ingest batch .tmp/PDFS
# then for each new sourceId (or script a loop over sources.json):
pnpm compendium compile src_abc123def456
```

**Equivalents** (if you prefer filters): `pnpm --filter @alexander-llm/cli exec compendium …`, `pnpm --filter web dev`, `pnpm --filter @alexander-llm/mcp start`.

## Configuration

| Mechanism | Purpose |
|-----------|---------|
| `compendium.config.yaml` (repo root) | LLM roles, model ids, prompt paths (`agents/prompts/*.md`), intake flags — validated at load |
| `COMPENDIUM_CONFIG_PATH` | Override config file location |
| `VAULT_PATH` | Vault git root; optional — defaults to **`./labwiki/vault`** (resolved from process cwd) when unset |
| `COMPENDIUM_MARKITDOWN` | Set to `0` to skip the **Microsoft MarkItDown** Python CLI during ingest |
| `COMPENDIUM_MARKITDOWN_BIN` | MarkItDown executable (default `markitdown`) |
| `COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT` | Azure Document Intelligence endpoint; passed to MarkItDown as `-d -e` |
| `COMPENDIUM_PYMUPDF` | Set to `0` to skip the **PyMuPDF** extraction path |
| `COMPENDIUM_PYMUPDF_PYTHON` / `COMPENDIUM_PYMUPDF_SCRIPT` | Override Python executable or `pymupdf_extract.py` path |
| `COMPENDIUM_PDF_OCR` | Set to `1` to run **Tesseract** OCR (Poppler `pdftoppm`) when text extraction is poor |
| `COMPENDIUM_PDF_OCR_MAX_PAGES` | Max pages to OCR per PDF (default `100`, cap `500`) |
| `LOG_LEVEL` | `debug` \| `info` \| `warn` \| `error` (CLI / shared logger) |

## LabWiki (M2)

Fixture workspace (canned benchmark): `fixtures/labwiki-mini-repo/` with `research.yaml` + `run.mjs`.

```bash
# optional: verify container prints metric
pnpm docker:labwiki-fixture

# full loop (vault must exist; Docker required)
pnpm smoke:labwiki
```

See `docs/labwiki-fixture.md` for the **canned vs real repo** decision.

## Testing

See **Scripts** above for `pnpm test`, `pnpm test:reset`, and `pnpm test:e2e`. Shell script sources and PDF/batch reset notes: **`docs/scripts.md`**.

**EVAL gates:** `docs/EVAL-M1.md`, `docs/EVAL-M2.md`.

## Agent quick reference

Use named tools instead of improvising shell pipelines — see **`agents/recipes.md`** and prompts under **`agents/prompts/`**.

## Troubleshooting

- **Web APIs 500** — `VAULT_PATH` must point to an initialized vault (`pnpm setup:vault`).
- **Git errors mentioning `labwiki/vault` and `.gitignore`** — the vault directory must be its **own** git repository (`labwiki/vault/.git`), not the monorepo worktree. Run `pnpm setup:vault` again; `ensureVaultReady` will `git init` inside `VAULT_PATH` when `.git` is missing there.
- **LLM errors** — Check keys and `COMP_LLM_PROVIDER` when both OpenAI and Anthropic keys are set; without keys, compile/answer use deterministic fallbacks.
- **Docker research fails** — Ensure Docker daemon is running and the host path passed to `--workspace` is the directory mounted at `/work` (absolute path recommended).

## Worker mode (Phase B)

Compile jobs can run asynchronously via BullMQ when Redis is available. The sync path remains the default.

```bash
# 1. Start Redis (via docker compose)
docker compose --profile worker up redis -d

# 2. Set REDIS_URL in .env or .env.local
echo 'REDIS_URL=redis://localhost:6379' >> .env.local

# 3. Start the worker process
pnpm worker

# 4. Enqueue compile jobs from CLI
pnpm compendium queue-compile src_abc123def456

# Or start everything together via docker compose
docker compose --profile worker up -d
```

Without `REDIS_URL`, all commands run synchronously as before. The worker processes `compendium:compile` jobs by calling the `compilePage` use case.

**Vault backup:**

```bash
pnpm backup:vault              # creates vault-backup-<date>.bundle in cwd
scripts/vault-backup.sh /backups  # output to custom directory
# Restore: git clone vault-backup-<date>.bundle restored-vault
```

## Public deploy (Phase E)

Expose the web dashboard with password auth and rate limiting.

```bash
# 1. Set env vars
export COMP_PUBLIC_MODE=1
export COMP_WEB_AUTH_PASSWORD="your-strong-password"

# 2a. Run locally (binds 0.0.0.0)
COMP_PUBLIC_MODE=1 COMP_WEB_AUTH_PASSWORD=secret pnpm start:web:public

# 2b. Or via Docker Compose
docker compose --profile public up -d
# → http://host:3000 (login required)
```

When `COMP_PUBLIC_MODE` is unset or `0`, the app stays bound to `127.0.0.1` (default, no auth needed).

See `docs/ops-slo.md` for SLOs, backup, and secret rotation.

## Layout

- `packages/application` — use cases (`ingestSource`, `compilePage`, `answerQuestion`, `runResearch`, …)
- `packages/vault`, `intake`, `processing`, `retrieval`, `providers`, `config`, `logging`
- `packages/store` — Zustand client-side state slices (Phase B)
- `packages/workers` — BullMQ queue definitions and typed job builders (Phase B)
- `apps/cli`, `apps/web`, `apps/mcp`
- `apps/worker` — BullMQ consumer for async compile jobs (Phase B)
