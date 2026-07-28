# Skill: compendium-onboard

**Trigger:** User is setting up Compendium for the first time, mentions a missing vault, missing `.env`, or asks how to get started.

## What to do

1. **Ask one question** to confirm intent:
   > "Are you setting up Compendium for the first time (or fixing a broken environment)?"

2. If yes → guide them to run:

   ```bash
   pnpm compendium onboard
   ```

   This wizard asks for vault path, LLM provider, and optional API key, then writes to `.env.local` and runs health checks automatically.

3. If they want non-interactive (CI / scripted):

   ```bash
   pnpm compendium onboard --defaults
   ```

4. After onboard, run the health check standalone anytime:

   ```bash
   pnpm compendium doctor          # human-readable
   pnpm compendium doctor --json   # machine-readable (CI)
   pnpm compendium doctor --fix    # auto-fix: create .env, init vault
   ```

## Quick-fix cheat sheet

| Symptom | Fix |
|---------|-----|
| `.env` missing | `pnpm compendium doctor --fix` |
| Vault has no `.git` | `pnpm compendium doctor --fix` or `pnpm setup:vault` |
| Both LLM keys set, no provider | Set `COMP_LLM_PROVIDER=openai` or `=anthropic` in `.env.local` |
| `markitdown` not found | `pnpm setup:cli-tools` |
| `docker` not running | Start Docker Desktop (only needed for `compendium research`) |

## Notes

- `.env.local` is gitignored — safe to store API keys there.
- After setup, ingest your first source: `pnpm compendium ingest url <url>`.
- See `agents/recipes.md` for the full command reference.
