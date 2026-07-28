# Security

## Reporting

Email or open a private GitHub security advisory for vulnerabilities in this repository. Do not file public issues for exploitable bugs until a fix is available.

## Trust model (current)

Compendium + LabWiki are designed as **local / same-machine** tools:

- Web should bind to `127.0.0.1` by default
- MCP stdio trusts the connecting IDE process
- Vault contents may be sent to LLM providers when keys are configured

Do **not** expose the web server or vault path on a public network without authentication (planned for Phase E).

## Secrets

- Never commit `.env`, `.env.local`, or API keys
- Use `.env.example` as the template only
- Rotate keys if they were ever committed or shared

## Content and providers

- Users may ingest third-party copyrighted material into their private vault — that is their responsibility
- When LLM providers are enabled, vault excerpts may be sent to those APIs subject to provider terms of service
- This project does not redistribute vault content

## AppSec expectations

- URL ingest must reject private / link-local / metadata SSRF targets
- Vault and MCP file paths must stay inside allowlisted roots (no arbitrary host FS reads)
- Concurrent vault git writes must be serialized to avoid corruption
- LLM prompts must fence untrusted vault/user content
