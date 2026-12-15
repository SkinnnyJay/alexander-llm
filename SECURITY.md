# Security

## Reporting

Report vulnerabilities through a [private GitHub security advisory](https://github.com/SkinnnyJay/alexander-llm/security/advisories/new). Do not file public issues for exploitable bugs until a fix is available.

## Trust model (current)

Compendium + LabWiki default to **local / same-machine** use:

- Web binds to `127.0.0.1` in local scripts (`pnpm dev` / `start:web`)
- MCP stdio trusts the connecting IDE process; filesystem URIs are sandboxed to CWD (+ allowlisted roots)
- Vault contents may be sent to LLM providers when keys are configured

**Public mode** (`COMP_PUBLIC_MODE=1`): requires `COMP_WEB_AUTH_PASSWORD`, HMAC-signed session cookies (`Secure` in public/prod), and per-client rate limits. Set `COMP_TRUST_PROXY=1` only behind a reverse proxy that overwrites `X-Forwarded-For`. Restart the process after toggling public mode.

Do **not** expose the web server without public mode + a strong password.

LabWiki `research.yaml` files run commands in Docker with a host directory mounted. Only run ones you trust.

## Secrets

- Never commit `.env`, `.env.local`, or API keys
- Use `.env.example` as the template only
- Rotate keys if they were ever committed or shared
- CI runs `pnpm audit --audit-level=high --prod` and gitleaks

## Content and providers

- Users may ingest third-party copyrighted material into their private vault — that is their responsibility
- When LLM providers are enabled, vault excerpts may be sent to those APIs subject to provider terms of service
- This project does not redistribute vault content

## AppSec expectations

- URL ingest must reject private / link-local / metadata SSRF targets (hostname + DNS resolution)
- Remote fetches are bounded with timeouts
- Vault and MCP file paths must stay inside allowlisted roots (no arbitrary host FS reads)
- Concurrent vault git writes (including branch/merge) must be serialized
- LLM prompts must fence untrusted vault/user content
- Public API errors are opaque (no stack/exception strings); details stay in logs with `requestId`
