# Security

## Reporting

Report vulnerabilities through a [private GitHub security advisory](https://github.com/SkinnnyJay/alexander-llm/security/advisories/new). Do not file public issues for exploitable bugs until a fix is available.

## Trust model (current)

Compendium and LabWiki default to local, same-machine use:

- Web binds to `127.0.0.1` in local scripts (`pnpm dev` / `start:web`)
- MCP stdio trusts the connecting IDE process. Tools reject file paths that resolve, through `..`, `file://` or symbolic links, outside the server's working directory
- `ingest_batch` skips, and reports, symbolic links that lead outside the working directory. The CLI has no such restriction: `ingest batch` follows links
- Vault contents may be sent to LLM providers when keys are configured

Public mode (`COMP_PUBLIC_MODE=1`) is for exposing the web server beyond your machine:

- It requires `COMP_WEB_AUTH_PASSWORD` and a separate `COMP_SESSION_SECRET` (at least 32 characters, never the password) that signs HMAC session cookies. Cookies are `Secure` in public and production mode.
- Sessions last 24 hours. Logout and a password change revoke them on the server.
- Rate limits are per client, keyed on the verified session, the trusted proxy header or the socket address, never a client-supplied header.
- Set `COMP_TRUST_PROXY=1` only behind a reverse proxy that overwrites `X-Forwarded-For`.
- Restart the process after toggling public mode.

Do not expose the web server without public mode and a strong password.

LabWiki `research.yaml` files run commands in Docker with a host directory mounted. Containers run with `--network none`, `--memory 1g`, `--pids-limit 256`, `--cap-drop ALL` and `no-new-privileges`; a config opts in to network access or larger limits with `network`, `memory` and `pidsLimit`. Only run configs you trust.

## Secrets

- Never commit `.env`, `.env.local`, or API keys
- Use `.env.example` as the template only
- Rotate keys if they were ever committed or shared
- Run `pnpm audit --audit-level=high --prod` and gitleaks before a release

## Content and providers

- Users may ingest third-party copyrighted material into their private vault. That is their responsibility
- When LLM providers are enabled, vault excerpts may be sent to those APIs subject to provider terms of service
- This project does not redistribute vault content

## Protections and limits

- Web page and PDF URL ingest rejects private, loopback, link-local, metadata and other reserved addresses (IPv4, and IPv6 outside global unicast except NAT64 addresses that carry a public IPv4 address), by hostname and DNS lookup, and blocks the fetch if the lookup fails. Each HTTP redirect is checked again. The check runs inside the connection's own DNS lookup, and the socket connects only to the addresses that passed it, so a hostname whose DNS answer changes after the check (DNS rebinding) cannot reach a private address. The request still carries the hostname, so the Host header, TLS SNI and certificate verification are unchanged.
- YouTube transcripts are fetched by the `youtube-transcript` library from the video ID. The pasted URL is checked once; the library's own requests and redirects are not
- Web page and PDF fetches have timeouts. Compressed replies (gzip, deflate, br; at most two stacked encodings) are decoded up to 64 MiB; anything else is refused
- Vault writes are limited to `raw/`, `wiki/` and `system/`, and are serialized within one process
- LLM prompts wrap vault and user content in delimiters; this does not prevent prompt injection
- Web API server errors return a generic message and a `requestId`; details stay in the logs. `/api/health` is the exception: its 503 has no `requestId`
