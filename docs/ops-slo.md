# Ops & SLOs — Compendium self-host

## Health endpoint

`GET /api/health` returns `200 { ok: true }` when the vault is reachable and git-initialized; otherwise `503`.

The Docker Compose `web` service (profile `public`) uses this as its healthcheck.

## Expected uptime

Self-hosted, single-node. No HA guarantees.

| Target | Value | Notes |
|--------|-------|-------|
| Availability | Best-effort (~99% during active use) | Single container; restart on failure via compose `restart: unless-stopped` or systemd |
| Recovery | Manual restart or auto-restart via Docker | No orchestrator; downtime = restart time |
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

When `COMP_PUBLIC_MODE=1`, API routes are rate-limited to **60 requests/minute per IP** (in-memory sliding window). Limits reset on process restart.

Affected routes: `/api/search`, `/api/vault-tree`, `/api/vault-file`.

## Monitoring

- Health: `curl http://host:3000/api/health`
- Logs: `docker compose --profile public logs web -f`
- Vault integrity: `git -C $VAULT_PATH fsck`
