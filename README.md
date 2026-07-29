# Compendium

**Compile your knowledge.**

Source code has compilers. Your knowledge deserves one too. Compendium takes raw inputs — PDFs, URLs, experiment logs, videos, scattered files — and compiles them into a structured, portable knowledge base. Every page is auditable markdown you own. Humans read it; AI agents build on it.

Unlike chat memory systems, Compendium treats knowledge as something that is compiled, reviewed, versioned, and tested before it becomes long-term context.

---

## Demo

```bash
# 1. Ingest a file into the vault
pnpm compendium ingest file ./README.md
# → Ingested: src_a1b2c3d4e5f6

# 2. Compile it into a structured wiki page
pnpm compendium compile src_a1b2c3d4e5f6

# 3. Search your knowledge base
pnpm compendium search "compile knowledge"

# 4. Ask a question
pnpm compendium answer -q "What does Compendium do?"
```

> **Without API keys:** `compile` copies raw content into the wiki as a passthrough page (no LLM extraction). `answer` returns matching vault excerpts instead of a synthesized response. Everything still works — you just get raw material instead of refined output. Add `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` to `.env.local` for full compilation and synthesis.

See [`docs/demo.md`](docs/demo.md) for a 5-minute guided walkthrough.

---

## How it works

```mermaid
flowchart LR
    S["Sources\nPDFs · URLs · files\nvideos · experiments"] -->|ingest| C["COMPILE\nnormalize → extract\nstructure → version"]
    C -->|write| K["Knowledge\nwiki/ markdown pages\ngit-versioned vault"]
    K -->|read| A["Agents\nCLI · MCP · Web\nsearch · answer · debate"]
```

**Ingest** normalizes any input into raw markdown. **Compile** turns raw into versioned wiki pages under `wiki/` (LLM polish when keys are set; offline passthrough otherwise), with source provenance in frontmatter. **Knowledge** lives as plain markdown in a git repository — every change is a commit, every page is diffable. **Agents** (CLI, MCP server, web dashboard) query the vault for search, Q&A, debate, and research automation.

Git is the versioning mechanism under the hood — not a workflow you need to learn. The vault is a nested git repo that Compendium manages automatically.

---

## Why Compendium?

| | Compendium | Obsidian | NotebookLM | Chat memory |
|---|---|---|---|---|
| **Ownership** | Markdown + git you control | Local files, proprietary sync | Google-hosted | Vendor-locked |
| **Compile step** | Raw → wiki page (LLM when keyed; else passthrough) | Manual note-taking | Upload-only summarization | No compilation |
| **Versioning** | Full git history, branching, diffs | File-level | None | None |
| **Programmatic access** | CLI, MCP tools, web API | Plugin ecosystem | Limited | API-specific |
| **Agent-ready** | MCP server as context source | Limited | Read-only notebooks | Ephemeral |

---

## LabWiki

LabWiki is the research automation loop built on Compendium. It runs experiments in Docker containers and writes results back to the knowledge base.

```
Hypothesis → Experiment → Measure → Judge → Knowledge
     ↑                                          |
     └──────────────────────────────────────────┘
```

Each experiment runs on its own git branch. The judge decides whether results merit merging into the main vault. Failed runs are kept for history — `git log --all` is the full experiment record.

```bash
# Requires Docker
pnpm compendium research -c research.yaml -w /path/to/workspace
```

Fixture workspace for testing: `fixtures/labwiki-mini-repo/` with `research.yaml` + `run.mjs`.

---

## Quick start

**Prerequisites:** Node **≥ 22**, pnpm **≥ 9**

```bash
# 1. Install
pnpm install
cp .env.example .env.local          # optional: add LLM API keys

# 2. Set up the vault
pnpm setup:vault                    # init vault git repo + skeleton

# 3. Verify
pnpm compendium doctor              # checks Node, pnpm, vault, optional tools

# 4. Ingest and compile
pnpm compendium ingest file ./README.md
pnpm compendium compile <sourceId>  # use the ID printed by ingest
```

**Offline-safe path** (no API keys, no Docker):

```bash
pnpm compendium ingest file ./some-document.pdf
pnpm compendium compile <sourceId>   # passthrough — raw content becomes wiki page
pnpm compendium search "query"       # full-text search across vault
pnpm compendium answer -q "question" # returns vault excerpts (no LLM synthesis)
pnpm test:e2e:cli                    # end-to-end spine test, fully offline
```

**Full bootstrap** (includes Python PDF tools + build):

```bash
pnpm setup                          # install, CLI tools (MarkItDown/.venv), vault, build
```

---

## Features

- **Ingest anything** — PDFs, URLs, YouTube transcripts, HTML, Office docs (`.docx`, `.pptx`, `.xlsx`), EPUB, batch folders. Multiple PDF extractors (MarkItDown, PyMuPDF, pdf-parse, Poppler) with best-result selection.
- **Compile, don't just store** — Raw sources become versioned wiki pages with source provenance. With LLM keys, the compiler polishes structure; offline, content is copied through so the pipeline still runs.
- **Own your knowledge** — Every page is plain markdown in a git repo. No database required. Export, fork, or move your vault anywhere.
- **Search and answer** — Full-text search ladder across your vault. Question answering grounded in vault content. Debate mode for pro/con analysis.
- **Agent-native** — MCP server for Cursor, VS Code, or any MCP client. CLI for scripting. Web dashboard for browsing.
- **LabWiki research loop** — Automate hypothesis → experiment → measure → judge cycles. Docker-based, branch-per-run, with structured diffs.
- **Offline-safe** — Core pipeline works without API keys or network. Add LLM keys for richer compilation and synthesis.

---

## Advanced

<details>
<summary><strong>Optional Redis / async workers</strong></summary>

Compile jobs can run asynchronously via BullMQ when Redis is available. The sync path remains the default.

```bash
docker compose --profile worker up redis -d
echo 'REDIS_URL=redis://localhost:6379' >> .env.local
pnpm worker                        # start BullMQ consumer
pnpm compendium queue-compile <sourceId>
```

</details>

<details>
<summary><strong>PDF OCR (scanned documents)</strong></summary>

For scanned PDFs, enable Tesseract OCR:

```bash
brew install poppler tesseract      # macOS
echo 'COMPENDIUM_PDF_OCR=1' >> .env.local
pnpm compendium ingest file ./scanned.pdf
```

Control page limit with `COMPENDIUM_PDF_OCR_MAX_PAGES` (default 100, cap 500).

</details>

<details>
<summary><strong>Public deploy</strong></summary>

Expose the web dashboard with password auth and rate limiting:

```bash
export COMP_PUBLIC_MODE=1
export COMP_WEB_AUTH_PASSWORD="your-strong-password"
pnpm start:web:public              # binds 0.0.0.0
# Or: docker compose --profile public up -d
```

When `COMP_PUBLIC_MODE` is unset, the app binds to `127.0.0.1` only. See [`docs/ops-slo.md`](docs/ops-slo.md) for SLOs and secret rotation.

</details>

<details>
<summary><strong>MCP server</strong></summary>

Point your MCP client at `pnpm mcp` (stdio). Available tools:

| Tool | Purpose |
|------|---------|
| `ingest_url`, `ingest_youtube`, `ingest_pdf`, `ingest_file` | Ingest sources |
| `ingest_article`, `ingest_crawl`, `ingest_batch` | Specialized ingest |
| `compile` | Compile a source into wiki pages |
| `search`, `answer` | Query the vault |
| `verify_answer`, `debate` | Verify and debate answers |
| `heal_vault` | Repair vault skeleton |
| `run_research` | LabWiki research loop |

Resources: `vault://system/index.md`, `vault://system/journal.jsonl`

</details>

<details>
<summary><strong>Vault backup</strong></summary>

```bash
pnpm backup:vault                  # creates vault-backup-<date>.bundle
# Restore: git clone vault-backup-<date>.bundle restored-vault
```

</details>

<details>
<summary><strong>Web dashboard</strong></summary>

```bash
pnpm dev                           # http://127.0.0.1:3000 (Turbopack)
pnpm build:web && pnpm start:web   # production build
```

</details>

<details>
<summary><strong>All root scripts</strong></summary>

| Script | What it runs |
|--------|--------------|
| `pnpm compendium <args…>` | CLI: `ingest`, `compile`, `search`, `answer`, `research`, … |
| `pnpm dev` | Next.js dev server (Turbopack) → http://localhost:3000 |
| `pnpm build:web` | Next.js production build |
| `pnpm start:web` | Next.js production server |
| `pnpm mcp` | MCP stdio server for Cursor / IDEs |
| `pnpm build` | TypeScript project references |
| `pnpm build:all` | `build` then `build:web` |
| `pnpm setup` | Full bootstrap: install, CLI tools, vault, build |
| `pnpm setup:cli-tools` | Re-run ingest CLI tools only (MarkItDown, PyMuPDF) |
| `pnpm setup:vault` | Init vault git repo + skeleton |
| `pnpm test` | Vitest |
| `pnpm test:e2e` | Playwright smoke (chromium, firefox, webkit) |
| `pnpm test:e2e:cli` | CLI spine: temp vault → ingest → compile → answer (offline) |
| `pnpm worker` | BullMQ worker (requires `REDIS_URL`) |
| `pnpm backup:vault` | Git bundle backup of the vault |
| `pnpm smoke:labwiki` | LabWiki end-to-end (Docker + vault) |
| `pnpm lint:web` | ESLint for `apps/web` |
| `pnpm typecheck` | TypeScript type check |

</details>

---

## Architecture

Clean Architecture with inward-only dependencies across four rings. Markdown + git is the canonical truth — any database is a derived read-model.

Full spec: [`docs/architecture.md`](docs/architecture.md)

## Agent recipes

CLI and MCP tool reference for agents: [`agents/recipes.md`](agents/recipes.md)

## Configuration

See [`.env.example`](.env.example) for all environment variables.

## License

MIT — see [`LICENSE`](LICENSE).

Security model: [`SECURITY.md`](SECURITY.md) · Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md)
