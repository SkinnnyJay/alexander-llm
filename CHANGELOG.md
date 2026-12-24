# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.1] - 2026-12-24

### Fixed

- Vulnerable dependencies resolve to patched releases.

### Changed

- Dependencies are current within their ranges, including BullMQ 6 for the compile worker.
- The README links the docs index, and the project site names the repository, states maturity and has readable diagram contrast.
- Dependabot runs monthly and skips major updates.

## [0.1.0] - 2026-12-18

### Added

- Ingest web pages, PDFs, YouTube transcripts and local files into a git-versioned markdown vault
- Compile sources into wiki pages, with an OpenAI or Anthropic key or as a plain copy without one
- Search, answer, verify, debate, watchlists and vault repair from the CLI, most of them also over MCP
- Web dashboard with search, activity, vault browser, with an optional password-protected public mode
- LabWiki research loop that runs experiments in Docker and records the results in the vault
- Optional Redis-backed compile worker
- `doctor` and `onboard` commands, and vault backup to a git bundle

### Changed

- LabWiki containers now run with `--network none`, `--memory 1g`, `--pids-limit 256`, `--cap-drop ALL` and `no-new-privileges`
- Experiments that need network access or more resources must opt in with `network: true`, `memory` or `pidsLimit` in `research.yaml`
- Sign session cookies with a separate `COMP_SESSION_SECRET` instead of the web password. It is required in public mode and generated into `COMP_DATA_DIR` locally
- Public deployments must now set `COMP_SESSION_SECRET`. The Docker image keeps its state in `/data`
- Add a session id so logout and a password change revoke sessions on the server
- Shorten sessions from 7 days to 24 hours
- Rename `apps/web/middleware.ts` to `proxy.ts` (Next.js 16), which runs on the Node.js runtime
- Rate-limit cookieless clients per connection, using the socket address the server stamps on each request (or `X-Forwarded-For` with `COMP_TRUST_PROXY=1`), so one client no longer exhausts a shared bucket; behind a proxy, set `COMP_TRUST_PROXY=1`
- Stop exporting `computeOverlap`, `deterministicVerdict`, `extractTerms`, `AsyncMutex` and `RUNNER_DEFAULT_TIMEOUT_MS` from package entry points
- Rename scripts to `verb:target`: `check:licenses`, `baseline:lighthouse`, `run:labwiki-fixture`; remove the redundant `build` and unused `build:all` scripts and inline `test:reset`
- MCP ingest refuses `.env` files; research rejects flag-like Docker image names and runs `patchCommand` only for accepted runs
- Pin GitHub Actions to commit SHAs, restrict workflow token permissions and group Dependabot updates
- Add package metadata, `CODEOWNERS`, issue forms, `.editorconfig`, `.gitattributes` and a gitleaks configuration

### Fixed

- Serialize vault git writes across processes with a lock file in `.git`, so the CLI, MCP server, web app and worker no longer collide on `index.lock`
- Escape prompt delimiter tags in vault pages, questions and answers so untrusted text cannot close its own block in compile, answer, verify and debate prompts
- Collapse newlines and control characters in vault commit messages so user or LLM text cannot forge `actor:` trailers
- Cap uncompressed response bodies at 64 MiB, as compressed ones already were
- Rate-limit by a verified session cookie only, so a forged cookie no longer gets its own bucket
- Honor `rediss://` TLS, usernames and percent-encoded passwords in the Redis URL

[Unreleased]: https://github.com/SkinnnyJay/alexander-llm/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/SkinnnyJay/alexander-llm/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/SkinnnyJay/alexander-llm/releases/tag/v0.1.0
