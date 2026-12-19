# Compendium (repo: alexander-llm)

<p align="center">
  <a href="https://skinnnyjay.github.io/alexander-llm/"><img src="docs/assets/banner.png" alt="Compendium: PDFs, URLs, videos and files flowing into one markdown note with a citation" width="720"></a>
</p>

Compile PDFs, URLs, videos and files into a git-versioned markdown knowledge base that people and AI agents can read.

## What it is

- Ingest turns a source into raw markdown: web pages, PDFs, YouTube transcripts, local files.
- Compile turns raw markdown into wiki pages. With an LLM key the page is rewritten; without one it is copied through.
- The vault is a plain git repository of markdown files. Every write is a commit.
- Access through a CLI, an MCP server and a local web dashboard.
- LabWiki runs experiments in Docker and records the results in the vault.

## Setup

You need Node 22 or newer (24 recommended), pnpm 9 or newer, and git. Docker, Redis and LLM keys are optional.

```bash
git clone https://github.com/SkinnnyJay/alexander-llm.git
cd alexander-llm
pnpm install
cp .env.example .env.local   # optional: add OPENAI_API_KEY or ANTHROPIC_API_KEY
pnpm setup:vault
pnpm compendium doctor
```

For better PDF and Office conversion, `pnpm run bootstrap` also installs MarkItDown and PyMuPDF into `.venv` (needs Python 3.10 to 3.12; on macOS it may install Poppler, Tesseract and Pandoc with Homebrew).

## Commands

| Command                                  | What it does                                  |
| ---------------------------------------- | --------------------------------------------- |
| `pnpm compendium ingest file <path>`     | Ingest a local file                           |
| `pnpm compendium ingest url <url>`       | Ingest a web page, PDF, gist or YouTube video |
| `pnpm compendium compile <sourceId>`     | Build a wiki page from a source               |
| `pnpm compendium search <query>`         | Search the vault                              |
| `pnpm compendium answer -q "<question>"` | Answer from the vault                         |
| `pnpm dev`                               | Web dashboard on http://127.0.0.1:3000        |
| `node apps/mcp/bin/mcp.cjs`              | MCP server over stdio                         |
| `pnpm test`                              | Unit and integration tests                    |

The full list is in [docs/cli.md](docs/cli.md).

## Example

This runs offline, with no API keys.

```bash
echo "# Release notes

Compendium stores knowledge as markdown in a git repository." > note.md

pnpm compendium ingest file ./note.md      # prints a source ID: src_...
pnpm compendium compile src_<id>           # use the printed ID
pnpm compendium search "knowledge"
pnpm compendium answer -q "knowledge"
```

Without an LLM key, `answer` lists the matching pages and their excerpts instead of writing a reply. Search matches text, so use words that appear in your pages.

The vault is in `labwiki/vault` unless you set `VAULT_PATH`.

## Links

- [Project page](https://skinnnyjay.github.io/alexander-llm/)
- Docs ([index](docs/README.md)): [CLI and configuration](docs/cli.md), [MCP server](docs/mcp.md), [LabWiki](docs/labwiki.md), [Deploy and operations](docs/deploy.md), [Architecture](docs/architecture.md)
- [Contributing](CONTRIBUTING.md) and [Code of conduct](CODE_OF_CONDUCT.md)
- [Security](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [MIT license](LICENSE)
