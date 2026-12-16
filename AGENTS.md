# alexander-llm — Project rules

Compendium + LabWiki monorepo. **Markdown + git is the canonical truth.** Databases and indexes are derived read-models, never sources of truth. Spec: `docs/architecture.md`. Scripts and ops: `docs/cli.md`. Agent CLI/MCP map: `agents/recipes.md`.

## Architecture (do not invent a parallel one)

Dependencies flow **inward only**:

| Ring | Packages                                                                                  | Rule                                                                                                          |
| ---- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 0    | `domain`, `contracts`, `errors`                                                           | No internal cross-imports between `domain` and `contracts`                                                    |
| 1    | `application`                                                                             | Use cases + port interfaces (`VaultPort`, `IntakePort`, `ProcessingPort`, …). **Never** import Ring 2         |
| 2    | `vault`, `intake`, `processing`, `retrieval`, `providers`, `config`, `logging`, `workers` | Implement ports and support code; `intake` / `processing` / `vault` do **not** import each other — only ports |
| 3    | `apps/cli`, `apps/web`, `apps/mcp`, `apps/worker`                                         | DI wiring only. Adapters do not import other adapters                                                         |

- Types: Zod schemas + `z.infer<>`. Do not hand-write duplicate interfaces for the same shape.
- Wire shapes live in `contracts`; domain entities in `domain`; orchestration in `application` use cases.
- New behavior: extend a use case or port. CLI/MCP/web handlers only parse input and call use cases.

## Repo facts

- Package manager is **pnpm** (Node ≥ 22). Prefer root scripts (`pnpm test`, `pnpm typecheck`, `pnpm compendium …`) over `npx` or filter one-liners.
- Vault lives at `VAULT_PATH` (default `./labwiki/vault`). It is a **nested git repo**, not monorepo files. Never commit vault contents into this repo; never "fix" vault data by editing ignored paths as if they were source.
- `.env` / `.env.local` are secrets — never commit. Document new vars in `.env.example` only.
- Commits use `<type>(<scope>): <summary>` (`feat` `fix` `chore` `refactor` `docs` `test`). Present tense, imperative, under 72 characters. Atomic by concern — not one mega-commit.
- LabWiki loop: the `runResearch` use case; runnable fixture in `fixtures/labwiki-mini-repo/`.

## Change discipline

- **No drive-by refactors** of ports, DI (`apps/*/src/di.ts`), or Zod schemas "while you're here."
- **No new packages, frameworks, or config layers** unless the task requires them. Prefer the existing ring and an existing use case.
- **No fake architecture:** wrappers around wrappers, empty "service" classes, unnecessary factories, speculative `options` bags, or comment essays that restate the code.
- **No README / AGENTS.md / docs rewrites** unless the user asked for docs. Touch docs only when behavior or public scripts actually change.
- **Check before adding** a CLI flag, MCP tool, or env var: `agents/recipes.md`, `.env.example` and `compendium.config.yaml` may already have it.
- **Match neighbors:** ESM, workspace `package.json` patterns, Vitest next to the package, thin adapters. Copy local style; do not import a foreign house style.
- **Determinism matters:** ingest/compile/answer must keep working without LLM keys (fallback paths exist). Do not hard-require network or API keys in unit tests.

## Verify before claiming done

Run the check that covers what you changed; do not assert green from reading code alone.

| Change                         | Run                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------- |
| Any TypeScript                 | `pnpm typecheck` and `pnpm test` (one file: `pnpm test <path>`)                                 |
| `apps/web`                     | also `pnpm lint` and `pnpm build:web`; `lint` covers only the web app, and `typecheck` skips it |
| CLI, ingest, compile or answer | also `pnpm test:e2e:cli` (offline)                                                              |
