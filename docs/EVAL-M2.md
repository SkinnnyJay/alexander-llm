# M2 EVAL — LabWiki loop

Complete only after **M1 EVAL** is green.

1. **research.yaml** — Schema in `packages/contracts` (`ResearchConfigSchema`); example at `fixtures/labwiki-mini-repo/research.yaml`.
2. **Docker** — Host has Docker; default image `node:22-bookworm` runs `runCommand` with workspace mounted at `/work`.
3. **Compose sanity** — `pnpm docker:labwiki-fixture` prints `LABWIKI_METRIC=0.42` (or run `pnpm smoke:labwiki` with vault initialized).
4. **CLI / MCP** — `pnpm compendium research -c … -w …` and MCP `run_research` create `research/run-*` branch and `wiki/runs/pg_*.md` run page + journal.
5. **Judge** — Deterministic path always applies; with LLM keys + `agents/prompts/judge.md`, provider may override JSON decision.
6. **Tests** — Unit/integration for metric parsing where present stay green; `pnpm test` passes.

Reference: roadmap **Pillar B** + integration proof in the program plan.
