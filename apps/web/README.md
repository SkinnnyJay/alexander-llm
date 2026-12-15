# Web app (`apps/web`)

Local dashboard for the Compendium vault (search, activity, vault browser).

From the **repo root**:

```bash
pnpm setup:vault   # once
pnpm dev
# → http://127.0.0.1:3000
```

Without `VAULT_PATH`, the app uses `labwiki/vault` at the repository root.

See the [root README](../../README.md) for setup. This app is **local-only** by default — do not expose it publicly without auth.
