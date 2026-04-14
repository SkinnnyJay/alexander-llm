# alexander-llm — Compendium + LabWiki

Monorepo for a **git-backed vault** (markdown truth), **LLM-assisted compile and Q&A**, and an optional **LabWiki** loop (Docker → metric → judge → wiki on a branch).

## Requirements

- Node **≥ 22**, pnpm **≥ 9**
- Docker (for LabWiki / `research` command)
- Optional: `OPENAI_API_KEY` and/or `ANTHROPIC_API_KEY` (if both are set, **`COMP_LLM_PROVIDER`** is required: `openai` or `anthropic`)

## Quick start

```bash
pnpm install
cp .env.example .env.local   # edit VAULT_PATH if needed
pnpm setup:vault             # or `pnpm setup` for full bootstrap + MarkItDown `.venv` + optional brew tools
pnpm dev
# → http://localhost:3000  (same as `pnpm dev:web`; `npm run dev` also works from repo root)
pnpm test
```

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
| `pnpm test:e2e` | Playwright smoke (install browsers once: `pnpm exec playwright install chromium`) |
| `pnpm test:e2e:cli` | CLI spine: temp vault → ingest file → compile → answer (offline / no LLM keys) |
| `pnpm smoke:labwiki` | LabWiki end-to-end against `fixtures/labwiki-mini-repo` (Docker + vault) |
| `pnpm docker:labwiki-fixture` | Print metric from compose fixture (sanity check Docker) |

**CLI examples:**

```bash
pnpm compendium ingest url "https://example.com"
pnpm compendium compile <sourceId>
pnpm compendium search "query"
pnpm compendium ingest inbox
pnpm compendium answer -q "What did we ingest?"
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

## Layout

- `packages/application` — use cases (`ingestSource`, `compilePage`, `answerQuestion`, `runResearch`, …)
- `packages/vault`, `intake`, `processing`, `retrieval`, `providers`, `config`, `logging`
- `apps/cli`, `apps/web`, `apps/mcp`
