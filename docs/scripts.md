# Shell / setup scripts

Sources live in `scripts/`. Root **`package.json`** exposes the ones you run day to day as **`pnpm <name>`**.

| `pnpm` script | File | Purpose |
|---------------|------|---------|
| `setup` | `scripts/setup.ts` | `pnpm install`, **`setup:cli-tools`** (MarkItDown in repo `.venv`, `git` check, macOS: `brew install poppler pandoc` if missing), `setup:vault`, `build`; seeds `.env` from `.env.example` if missing |
| `setup:cli-tools` | `scripts/setup-cli-tools.ts` | Ingest-related CLIs only (re-runnable without full setup) |
| `dev` / `dev:web` | _(workspace)_ | Next.js app (`apps/web`), Turbopack — http://localhost:3000 |
| `setup:vault` | `scripts/setup-vault.ts` | Create `VAULT_PATH` dirs, `git init` if needed, skeleton `system/*`, initial commit |
| `test:reset` | `scripts/reset-test-fixtures.sh` | Clear repo `.tmp/*`, ensure `.tmp/PDFS`, remove stray `retrieval.sqlite` (does **not** wipe the vault git tree) |
| `test:e2e:cli` | `scripts/e2e-spine.sh` | Temp vault → `ingest file --json` → parse sourceId with `node` → `compile` → `answer` (forces empty LLM keys for deterministic path). Uses `--json` flag for machine-readable sourceId extraction. |
| `smoke:labwiki` | `scripts/labwiki-smoke.sh` | Full LabWiki loop against `fixtures/labwiki-mini-repo`. **Requires Docker** (runs a container via `docker run`). Needs vault. |

**Related (no bash file):** `pnpm test` (Vitest workspace), `pnpm test:e2e` (Playwright; uses `e2e/global-setup.js` to ensure vault), `pnpm docker:labwiki-fixture` (compose one-shot metric).

**PDF / batch repeatability:** Put fixtures under `.tmp/PDFS` (nested subfolders are scanned), run `pnpm test:reset`, then `pnpm compendium ingest batch .tmp/PDFS`. Ingest writes **`raw/src_*.md`** only. To build wiki pages, run **`pnpm compendium compile-batch`** (reads **`system/inbox-manifest.json`** from inbox/batch ingest) or **`pnpm compendium compile <sourceId>`** per source — outputs **`wiki/concepts/pg_*.md`** (by default). Check **`system/inbox-manifest.json`** for per-file errors. For a clean vault, use a fresh `VAULT_PATH` and `pnpm setup:vault`. **MarkItDown + PyMuPDF:** `pnpm setup` / `pnpm setup:cli-tools` create **`.venv/`** with **`python3.12`** / **`python3.11`** / **`python3.10`** when those are on `PATH` (falls back to `python3`), then install **`pymupdf`** and **`markitdown[all]>=0.1.5`** separately (PEP-668-safe). They may append **`COMPENDIUM_MARKITDOWN_BIN`**. If pip ever installed **`markitdown` 0.0.x** (common with bleeding-edge Python), run **`rm -rf .venv && pnpm setup:cli-tools`** after installing **`brew install python@3.12`**. PDF ingest runs **`scripts/pymupdf_extract.py`** via that venv’s Python unless overridden — see `.env.example` (`COMPENDIUM_PYMUPDF_*`).
