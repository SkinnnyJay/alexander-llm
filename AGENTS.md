# Agent guide

Compendium and LabWiki monorepo. Markdown and git are the canonical truth; databases and indexes are derived read-models, never sources of truth. Read [docs/architecture.md](docs/architecture.md) for the spec, [docs/cli.md](docs/cli.md) for scripts and operations, [agents/recipes.md](agents/recipes.md) for the CLI and MCP map, and [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution checks.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them. Don't pick silently.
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
- If you notice unrelated dead code, mention it. Don't delete it.

When your changes create orphans:

- Remove imports, variables and functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" becomes "Write tests for invalid inputs, then make them pass".
- "Fix the bug" becomes "Write a test that reproduces it, then make it pass".
- "Refactor X" becomes "Ensure tests pass before and after".

For multi-step tasks, state a brief plan:

```text
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

These guidelines are working if there are fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## Architecture

Dependencies flow inward only. Do not invent a parallel structure.

| Ring | Packages                                                                                  | Rule                                                                                                          |
| ---- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 0    | `domain`, `contracts`, `errors`                                                           | No internal cross-imports between `domain` and `contracts`                                                    |
| 1    | `application`                                                                             | Use cases and port interfaces (`VaultPort`, `IntakePort`, `ProcessingPort`, ...). Never import Ring 2         |
| 2    | `vault`, `intake`, `processing`, `retrieval`, `providers`, `config`, `logging`, `workers` | Implement ports and support code. `intake`, `processing` and `vault` do not import each other, only the ports |
| 3    | `apps/cli`, `apps/web`, `apps/mcp`, `apps/worker`                                         | DI wiring only. Adapters do not import other adapters                                                         |

- Types are Zod schemas with `z.infer<>`. Do not hand-write a second interface for the same shape.
- Wire shapes live in `contracts`, domain entities in `domain`, orchestration in `application` use cases.
- New behavior extends a use case or a port. CLI, MCP and web handlers parse input and call use cases.
- `packages/store` holds the Zustand slices for the web app.

## Repository map and ownership

- `packages/*` and `apps/*`: the rings above. `apps/web` is the dashboard, `apps/mcp` the MCP server, `apps/worker` the compile worker (needs Redis).
- `docs/`: architecture, CLI, MCP, deploy and LabWiki docs. `agents/recipes.md` and `agents/prompts/` hold the agent command map and prompt templates.
- `scripts/`: setup, e2e and ops scripts, named `verb:target` in `package.json` (`check:licenses`, `baseline:lighthouse`, `run:labwiki-fixture`). Use the root script, not the file.
- `fixtures/labwiki-mini-repo/`: the runnable fixture for the `runResearch` use case (the LabWiki loop).
- `e2e/`: Playwright specs for the dashboard. `scripts/e2e-spine.sh`: the offline CLI end-to-end.
- The vault lives at `VAULT_PATH` (default `./labwiki/vault`). It is a nested git repo, ignored by this one. Do not fix vault data by editing ignored paths as if they were source.
- `.github/CODEOWNERS` names the reviewer. `.worktrees/` holds other checkouts; leave it alone.
- pnpm is the package manager (Node 22 or newer). Prefer root scripts (`pnpm test`, `pnpm typecheck`, `pnpm compendium ...`) over `npx` or filter one-liners.

## Working agreements

Repo-specific rules on top of the principles above:

- No drive-by refactors of ports, DI (`apps/*/src/di.ts`) or Zod schemas.
- No new packages, frameworks or config layers unless the task requires them. Prefer the existing ring and an existing use case.
- Before adding a CLI flag, MCP tool or env var, check `agents/recipes.md`, `.env.example` and `compendium.config.yaml`. Document new env vars in `.env.example` only.
- Match neighbors: ESM, workspace `package.json` patterns, Vitest next to the package, thin adapters.
- Ingest, compile and answer must keep working without LLM keys (fallback paths exist). Unit tests must not require the network or API keys.
- Touch docs only when behavior or public scripts change, or when asked.

## Validation and evidence

Run the check that covers what you changed. Do not claim green from reading code.

| Command                                    | When                           | What it proves                                                                         |
| ------------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------- |
| `pnpm typecheck`                           | Any TypeScript change          | `tsc --build` passes for the referenced packages and `cli`, `mcp`, `worker`; skips web |
| `pnpm test` (one file: `pnpm test <path>`) | Any TypeScript change          | Vitest unit and integration tests pass, offline                                        |
| `pnpm lint`                                | Any change                     | Biome, the repeated-string check and Ruff pass (Ruff runs through `uvx`)               |
| `pnpm format:check`                        | Any change                     | Biome and Ruff formatting is clean; `pnpm format` fixes it                             |
| `pnpm build:web`                           | `apps/web`                     | The web app builds, which `typecheck` does not cover                                   |
| `pnpm test:e2e:cli`                        | CLI, ingest, compile or answer | The offline spine works: temp vault, ingest, compile, answer, with LLM keys cleared    |

- Never call an unrun or unavailable check a pass. Docker (LabWiki, `pnpm smoke:labwiki`, `pnpm run:labwiki-fixture`), browsers (`pnpm test:e2e`), Redis (the worker, `queue-compile`) and live LLM paths may not be available; say which checks you did not run and why.
- Record failed, blocked and unrun checks in your report, with the command and the error.
- A flaky test is never skipped, retried until green or patched with a sleep. Find the cause, or delete the test and say why.
- Check current repository state (branch, `git status`, the files themselves) before trusting a saved plan or earlier notes.
- A mock or a single test is not an end-to-end claim. Say what was exercised and what was stubbed.

## Security and data handling

- `.env` and `.env.local` are secrets and are never committed; only `.env.example` is tracked. Do not print secrets in logs, commits or reports.
- Untrusted content (vault pages, fetched pages, questions) is wrapped in delimiter tags in prompts and escaped with `escapePromptDelimiters` (`packages/domain/src/prompt-delimiters.ts`), so it cannot pose as instructions. Keep that when adding a prompt.
- Outbound fetches for ingest go through the SSRF guard and pinned fetch in `packages/intake/src/normalizers` (`ssrf-guard.ts`, `pinned-fetch.ts`, `safe-fetch.ts`). Do not add a raw `fetch` for user-supplied URLs.
- `COMP_SESSION_SECRET` signs web sessions (32 or more characters, different from the password). `COMP_DATA_DIR` holds `sessions.json` and the generated secret. Neither goes into the repo.
- LabWiki research containers run with no network by default (`--network none`). Network access is an explicit `network: true` opt-in in `research.yaml`; do not widen the defaults.
- Vault contents are never committed to this repo. Report vulnerabilities as described in `SECURITY.md`.

## Communication and workflow

- Explain outcomes and remaining work plainly: what changed, what was verified, what is left.
- Ask only for missing information or decisions that belong to the user.
- A request for research, a plan, a review, local changes, a commit, a PR, a merge or a deployment has the scope it states. Do not assume one includes the others.
- Each push needs the owner's yes. Do not push, delete branches or touch other repositories without it.
- Do not write personal memory or message other people without explicit authorization.
- Commits use Conventional Commits: `<type>(<scope>): <summary>`, with `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`, `build` or `perf`. Present tense, imperative, under 72 characters, one concern per commit.
