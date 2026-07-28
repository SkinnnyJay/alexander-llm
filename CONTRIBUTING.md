# Contributing

## Prerequisites

- Node **24** recommended (Active LTS); Node **≥ 22** supported
- pnpm **≥ 9**
- git
- Optional: Docker (LabWiki), Python 3.10–3.12 (MarkItDown PDF ingest)

```bash
pnpm install
pnpm setup          # or pnpm setup:vault for vault only
pnpm test
pnpm typecheck
```

## Checks before a PR

```bash
pnpm test
pnpm typecheck
pnpm lint:web
pnpm test:e2e:cli
```

## Architecture

Dependencies flow **inward only** (see `CLAUDE.md` and `docs/architecture.md`):

- Ring 0: `domain`, `contracts`, `errors`
- Ring 1: `application` (ports; never imports Ring 2)
- Ring 2: adapters implementing ports
- Ring 3: `apps/cli`, `apps/web`, `apps/mcp` (DI only)

Do not invent parallel packages or put business logic in route handlers beyond parsing and calling use cases.

## Commits

Use `toad:<type>(<scope>): <summary>` — present tense, imperative, under 72 characters.

Types: `feat` `fix` `chore` `refactor` `docs` `test`.

## Trust model

CLI, web, and MCP are **localhost / same-machine** tools until a documented cloud auth deploy (Phase E). Do not expose the web UI on a public interface without auth.
