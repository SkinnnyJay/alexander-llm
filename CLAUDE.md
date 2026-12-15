# alexander-llm — Project rules

Compendium + LabWiki monorepo. **Markdown + git is the canonical truth.** Databases and indexes are derived read-models, never sources of truth. Spec: `docs/architecture.md`. Scripts and ops: `docs/cli.md`. Agent CLI/MCP map: `agents/recipes.md`.

## Architecture (do not invent a parallel one)

Dependencies flow **inward only**:

| Ring | Packages | Rule |
|------|----------|------|
| 0 | `domain`, `contracts`, `errors` | No internal cross-imports between `domain` and `contracts` |
| 1 | `application` | Use cases + port interfaces (`VaultPort`, `IntakePort`, `ProcessingPort`, …). **Never** import Ring 2 |
| 2 | `vault`, `intake`, `processing`, `retrieval`, `providers`, `config`, `logging` | Implement ports; `intake` / `processing` / `vault` do **not** import each other — only ports |
| 3 | `apps/cli`, `apps/web`, `apps/mcp` | DI wiring only. Adapters do not import other adapters |

- Types: Zod schemas + `z.infer<>`. Do not hand-write duplicate interfaces for the same shape.
- Wire shapes live in `contracts`; domain entities in `domain`; orchestration in `application` use cases.
- New behavior: extend a use case or port — do not put business logic in CLI/MCP/web route handlers beyond parsing and calling use cases.

## Repo facts agents get wrong

- Package manager is **pnpm** (Node ≥ 22). Prefer root scripts (`pnpm test`, `pnpm typecheck`, `pnpm compendium …`, `pnpm lint`) over inventing `npx` / filter one-liners.
- Vault lives at `VAULT_PATH` (default `./labwiki/vault`). It is a **nested git repo**, not monorepo files. Never commit vault contents into this repo; never "fix" vault data by editing ignored paths as if they were source.
- `.env` / `.env.local` are secrets — never commit. Document new vars in `.env.example` only.
- `scratchpad/` is local working notes — do not commit.
- Commits use `<type>(<scope>): <summary>` (`feat` `fix` `chore` `refactor` `docs` `test`). Present tense, imperative, under 72 characters. Atomic by concern — not one mega-commit.

## Anti-slop (this codebase)

Refuse the default LLM patch pattern:

- **No drive-by refactors** of ports, DI (`apps/*/src/di.ts`), or Zod schemas "while you're here."
- **No new packages, frameworks, or config layers** unless the task requires them. Prefer the existing ring and an existing use case.
- **No fake architecture:** wrappers around wrappers, empty "service" classes, unnecessary factories, speculative `options` bags, or comment essays that restate the code.
- **No README / CLAUDE / docs rewrites** unless the user asked for docs. Touch docs only when behavior or public scripts actually change.
- **No inventing CLI flags, MCP tools, or env vars** that duplicate `agents/recipes.md` / `.env.example` / `compendium.config.yaml`.
- **Match neighbors:** ESM, workspace `package.json` patterns, Vitest next to the package, thin adapters. Copy local style; do not import a foreign house style.
- **Determinism matters:** ingest/compile/answer must keep working without LLM keys (fallback paths exist). Do not hard-require network or API keys in unit tests.
- **Verify before claiming done:** run the relevant check (`pnpm typecheck`, `pnpm test`, targeted package test, or the script named in the task). Do not assert green from reading code alone.

## Where to look first

| Need | Start here |
|------|------------|
| Use case / ports | `packages/application/src/` |
| Ingest normalizers | `packages/intake/src/normalizers/` |
| Compile | `packages/processing/` |
| Vault git ops | `packages/vault/` |
| CLI surface | `apps/cli/src/index.ts` + `di.ts` |
| MCP tools | `apps/mcp/src/server.ts` |
| Web vault UI | `apps/web/` |
| LabWiki loop | `runResearch` use case + `fixtures/labwiki-mini-repo/` |

When stuck on product intent, read `docs/architecture.md` — do not invent a second design.
