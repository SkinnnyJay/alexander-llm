# M1 EVAL — Compendium spine

Run this checklist before starting M2. If any item fails, fix and re-run the full list.

1. **Vault + bootstrap** — `pnpm setup:vault` (or full `pnpm setup`) creates `VAULT_PATH` git repo with skeleton files.
2. **Ingest** — `pnpm compendium ingest url "<https URL>"` writes `raw/src_*.md` and journal entry; discrete commands exist: `url`, `youtube`, `pdf`, `file`, `article`, `crawl`, `batch`, **`inbox`** (default `./inbox`).
3. **Batch + manifest** — `pnpm compendium ingest batch <dir>` or **`ingest inbox`** updates `system/inbox-manifest.json` with per-file status.
4. **Compile** — `pnpm compendium compile <sourceId>` produces `wiki/concepts/pg_*.md`, updates `system/index.md` when configured.
5. **Search / answer** — `pnpm compendium search "<q>"` uses the **index → frontmatter → body** ladder (wiki, then raw); `pnpm compendium answer -q "<q>"` runs without error (LLM optional). **`pnpm test:e2e:cli`** exercises ingest → compile → answer on a temp vault.
6. **Web** — `pnpm dev` (or `pnpm dev:web`); dashboard shows charts, activity calendar, commit graph, search (uses `VAULT_PATH`).
7. **MCP** — `pnpm mcp` starts stdio server; tools mirror CLI (`ingest_*`, `compile`, `search`, `answer`, `run_research`); resources expose **`vault://system/index.md`** and **`vault://system/journal.jsonl`**.
8. **Tests** — `pnpm test` passes; `pnpm test:reset` clears `.tmp` scratch (see `docs/scripts.md` — vault is not deleted); **`pnpm test:e2e:cli`** and **`pnpm test:e2e`** (Playwright) pass.
9. **Docs** — README happy path matches reality; `agents/recipes.md` lists tool → intent mapping.

Reference: roadmap **Pillar A** in the program plan.
