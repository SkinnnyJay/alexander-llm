# Web app (`apps/web`)

Local dashboard for the Compendium vault (search, activity, vault browser).

From the **repo root**:

```bash
pnpm setup:vault   # once
VAULT_PATH=$PWD/labwiki/vault pnpm dev
# → http://127.0.0.1:3000
```

Or create `apps/web/.env.local` with `VAULT_PATH=../../labwiki/vault` (path relative to `apps/web`).

See the [root README](../../README.md) for CLI, MCP, and full setup. This app is **local-only** by default — do not expose it publicly without auth.
