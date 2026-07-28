Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

# alexander-llm — Project rules

Compendium + LabWiki monorepo. **Markdown + git is the canonical truth.** Databases and indexes are derived read-models, never sources of truth. Spec: `docs/architecture.md`. Scripts and ops: `README.md`. Agent CLI/MCP map: `agents/recipes.md`. Backlog: `TODOS.md`.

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

- Package manager is **pnpm** (Node ≥ 22). Prefer root scripts (`pnpm test`, `pnpm typecheck`, `pnpm compendium …`, `pnpm lint` / `pnpm lint:web`) over inventing `npx` / filter one-liners.
- Vault lives at `VAULT_PATH` (default `./labwiki/vault`). It is a **nested git repo**, not monorepo files. Never commit vault contents into this repo; never "fix" vault data by editing ignored paths as if they were source.
- `.env` / `.env.local` are secrets — never commit. Document new vars in `.env.example` only.
- `scratchpad/` is local working notes — do not commit unless asked.
- Commits use `toad:<type>(<scope>): <summary>` (`feat` `fix` `chore` `refactor` `docs` `test`). Present tense, imperative, under 72 characters. Atomic by concern — not one mega-commit.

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

## Skill routing

When the user's request matches an available skill, invoke it. When in doubt, invoke the skill.

- Product ideas/brainstorming → `/office-hours`
- Strategy/scope → `/plan-ceo-review`
- Architecture → `/plan-eng-review`
- Full review pipeline → `/autoplan`
- Bugs/errors → `/investigate`
- QA → `/qa` or `/qa-only`
- Ship/deploy/PR → `/ship` or `/land-and-deploy`

