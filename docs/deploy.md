# Deploy and operations

## Public deploy

The web dashboard binds to `127.0.0.1` by default. To expose it, set a password and use public mode. The web app does not read the root `.env` files, so export the variables in the shell that runs it.

```bash
export COMP_PUBLIC_MODE=1
export COMP_WEB_AUTH_PASSWORD="a-long-random-password"
export COMP_SESSION_SECRET="$(openssl rand -hex 32)"   # required; not the password
export VAULT_PATH="/absolute/path/to/vault"   # optional; default is labwiki/vault
pnpm build:web && pnpm start:web:public
```

`start:web:public` listens on `0.0.0.0`, port 3000 (`PORT` changes it). Put it behind a TLS proxy: session cookies are marked `Secure` in public mode. Sessions last 24 hours.

`COMP_SESSION_SECRET` signs the session cookies. It is required in public mode, must be at least 32 characters and must differ from the password. Keep it fixed across restarts, or every session ends. The web app also writes `sessions.json` (the logout and password-change revocation list) to `COMP_DATA_DIR` (default `./.compendium`; `/data` in the Docker image, mounted as the `web-data` volume by `docker-compose.yml`). Locally, without public mode, the secret is generated into `session-secret` in that directory.

## Health endpoint

`GET /api/health` returns `200` with `ok: true` when the vault directory exists and is a git repository; otherwise `503`. It does not require a session.

## Backup

See [Backup](cli.md#backup). `pnpm compendium doctor` warns when the vault has no git remote.

## Changing the password

Set the new `COMP_WEB_AUTH_PASSWORD` and restart the web process. Existing sessions stop working: the server notices the new password and revokes every session issued before it. Logging out revokes that session on the server, so a copied cookie stops working too.

## Rate limits (public mode)

When `COMP_PUBLIC_MODE=1`, these routes are limited to 60 requests per minute per client, using an in-memory sliding window that resets on restart:

`/api/auth/login`, `/api/search`, `/api/vault-tree`, `/api/vault-file`, `/api/vault-commits`, `/api/git-activity`

Clients are identified by a verified session cookie, or by `X-Forwarded-For` when `COMP_TRUST_PROXY=1`. Everyone else is keyed on the socket address of the connection, which the server stamps itself (`instrumentation.ts`); a client-supplied header never counts. One cookieless client therefore cannot use up a shared bucket and lock others out. Behind a proxy without `COMP_TRUST_PROXY=1`, every request comes from the proxy's address and shares one bucket, so set it there. Set `COMP_TRUST_PROXY=1` only behind a proxy that overwrites that header.

## Monitoring

- Health: `curl http://host:3000/api/health`
- Logs: the web process writes to stdout
- Vault integrity: `git -C "$VAULT_PATH" fsck`
