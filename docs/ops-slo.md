# Deploy and operations

## Public deploy

The web dashboard binds to `127.0.0.1` by default. To expose it, set a password and use public mode.

```bash
export COMP_PUBLIC_MODE=1
export COMP_WEB_AUTH_PASSWORD="a-long-random-password"
pnpm build:web && pnpm start:web:public
# or: docker compose --profile public up -d
```

Put it behind a TLS proxy: session cookies are marked `Secure` in public mode.

## Health endpoint

`GET /api/health` returns `200 { ok: true }` when the vault is reachable and git-initialized; otherwise `503`.

The Docker Compose `web` service (profile `public`) uses this as its healthcheck.

## Expected uptime

Self-hosted, single-node. No HA guarantees.

| Target | Value | Notes |
|--------|-------|-------|
| Availability | Best-effort (~99% during active use) | Single container; the compose file sets no restart policy, so add one or use systemd |
| Recovery | Manual restart | No orchestrator; downtime = restart time |
| Data loss | None — vault is git; backup via `scripts/vault-backup.sh` | Image is stateless; vault mounted read-only in public mode |

## Backup

Run `pnpm backup:vault` (or `scripts/vault-backup.sh`) to create a git bundle. Restore:

```bash
git clone vault-backup-<date>.bundle restored-vault
```

`pnpm compendium doctor` warns when no vault remote is configured.

## Secrets rotation

1. Change `COMP_WEB_AUTH_PASSWORD` in `.env` / environment
2. Restart the web container — existing sessions expire (cookie HMAC uses the password as key)
3. No DB migration or state cleanup needed

All secrets live in environment variables only. Never baked into Docker images. `gitleaks` in CI catches accidental commits.

## Rate limits (public mode)

When `COMP_PUBLIC_MODE=1`, API routes are rate-limited to **60 requests/minute per client** (in-memory sliding window). Clients are identified by session cookie, or by `X-Forwarded-For` when `COMP_TRUST_PROXY=1`; others share one bucket. Limits reset on process restart.

Affected routes: `/api/search`, `/api/vault-tree`, `/api/vault-file`.

## Monitoring

- Health: `curl http://host:3000/api/health`
- Logs: `docker compose --profile public logs web -f`
- Vault integrity: `git -C $VAULT_PATH fsck`
