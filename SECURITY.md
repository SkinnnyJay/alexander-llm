# Security

## Reporting

Report vulnerabilities through a [private GitHub security advisory](https://github.com/SkinnnyJay/alexander-llm/security/advisories/new). Do not file public issues for exploitable bugs until a fix is available.

## Trust model (current)

Compendium + LabWiki default to **local / same-machine** use:

- Web binds to `127.0.0.1` in local scripts (`pnpm dev` / `start:web`)
- MCP stdio trusts the connecting IDE process. Tools reject file paths outside the server's working directory, except that `ingest_pdf` does not check a relative path that does not start with `./` or `../`
- `ingest_batch` checks only the directory you pass it. It follows symbolic links inside that directory, so it can read files outside the working directory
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

## Protections and limits

- URL ingest rejects private, loopback, link-local and metadata addresses, by hostname and DNS lookup. The check applies to the URL you give; HTTP redirects are followed without being re-checked. IPv4-mapped IPv6 addresses are not recognized as private, and a failed DNS lookup does not block the fetch, so do not rely on this check against hostile URLs
- Web page and PDF fetches have timeouts
- Vault writes are limited to `raw/`, `wiki/` and `system/`, and are serialized within one process
- LLM prompts wrap vault and user content in delimiters; this does not prevent prompt injection
- Web API server errors return a generic message and a `requestId`; details stay in the logs. `/api/health` is the exception: its 503 has no `requestId`
