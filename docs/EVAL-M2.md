# M2 EVAL — LabWiki V1 loop

Complete only after **M1 EVAL** is green.

1. **research.yaml** — Schema in `packages/contracts` (`ResearchConfigSchema`); example at `fixtures/labwiki-mini-repo/research.yaml`. Optional `patchCommand` field runs a post-keep patch step.
2. **Docker** — Host has Docker; default image `node:24-bookworm` runs `runCommand` with workspace mounted at `/work`. Mount is `:ro` by default; `:rw` when `patchCommand` is set.
3. **Compose sanity** — `pnpm docker:labwiki-fixture` prints `LABWIKI_METRIC=0.42` (or run `pnpm smoke:labwiki` with vault initialized).
4. **CLI / MCP** — `pnpm compendium research -c … -w …` and MCP `run_research` create `research/run-*` branch and `wiki/runs/pg_*.md` run page + journal.
5. **Judge** — Deterministic path always applies; with LLM keys + `agents/prompts/judge.md`, provider may override JSON decision.
6. **Patch step** — When `patchCommand` is set in research.yaml and judge decides `keep`, the command runs in the same Docker workspace. A `labwiki.patch` journal event is recorded on success. If absent, no patch step runs.
7. **Tests** — Unit tests for metric parsing, judge decisions, patchCommand wiring, and fixture validation stay green without Docker or LLM keys; `pnpm test` passes.

Reference: roadmap **Phase C** + integration proof in the program plan.
