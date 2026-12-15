# 5-minute demo — offline, no API keys required

This walkthrough runs entirely offline. No LLM API keys, no Docker, no Redis.

**What you'll do:** Ingest a file → compile it → search the vault → ask a question.

## Prerequisites

- Node **≥ 22**, pnpm **≥ 9**
- ~2 minutes for install + setup

## Setup

```bash
git clone https://github.com/SkinnnyJay/alexander-llm.git && cd alexander-llm
pnpm install
cp .env.example .env.local          # leave API keys blank
pnpm setup:vault                    # init vault git repo
pnpm compendium doctor              # should show green checks
```

## Step 1: Ingest a file

```bash
pnpm compendium ingest file ./README.md
```

Output:

```
Ingested: src_<hash>
Raw path: raw/src_<hash>.md
```

The file is now normalized to markdown and stored in `labwiki/vault/raw/`. Copy the `src_…` ID for the next step.

## Step 2: Compile

```bash
pnpm compendium compile src_<hash>
```

Output:

```
✓ pg_<hash> — <title from H1 or sourceId>
  wiki/concepts/pg_<hash>.md mode=passthrough …
  Compile used passthrough (no LLM): …
```

> **Without API keys**, compile runs in passthrough mode — raw content is copied into the wiki page. With API keys, the LLM compiler polishes structure into a wiki page (claims/backlinks extraction is not fully wired yet).

Check the result:

```bash
ls labwiki/vault/wiki/concepts/
cat labwiki/vault/wiki/concepts/pg_*.md | head -30
```

## Step 3: Search

```bash
pnpm compendium search "knowledge"
```

Returns matching vault pages. Search works across both `raw/` and `wiki/` content.

## Step 4: Answer a question

```bash
pnpm compendium answer -q "knowledge"
```

> **Without API keys**, this returns matching vault excerpts rather than a synthesized answer. Add `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` to `.env.local` for LLM-powered synthesis.

## Step 5: Inspect the vault

The vault is a plain git repo. Every operation above created git commits:

```bash
cd labwiki/vault
git log --oneline
```

You'll see structured commit messages like:

```
abc1234 intake.normalize(src_...): file → raw markdown
def5678 system.journal: 1 event flushed
ghi9012 processing.compile(pg_...): concept page updated
```

## What's next

| Goal | Command |
|------|---------|
| Ingest a PDF | `pnpm compendium ingest file ./paper.pdf` |
| Ingest a URL | `pnpm compendium ingest url "https://example.com"` |
| Batch ingest a folder | `pnpm compendium ingest batch ./my-docs/` |
| Use the inbox | Drop files in `inbox/`, then `pnpm compendium ingest inbox` |
| Web dashboard | `pnpm dev` → http://127.0.0.1:3000 |
| MCP in Cursor | See [MCP server](mcp.md) |
| Run tests | `pnpm test:e2e:cli` (offline end-to-end spine) |
| Add LLM keys | Edit `.env.local`, add `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` |
| LabWiki research | Requires Docker — see [LabWiki](labwiki.md) |

## Troubleshooting

- **`doctor` shows warnings** — Follow the printed suggestions. Most are optional tool checks.
- **Compile produces raw passthrough** — Expected without API keys. Add keys for structured extraction.
- **`VAULT_NOT_INITIALIZED`** — Run `pnpm setup:vault` again.
- **PDF ingest is plain text** — Run `pnpm run bootstrap` to install MarkItDown + PyMuPDF for richer extraction.
