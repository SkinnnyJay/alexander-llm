# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-07-29

### Added
- Phase A public spine: CI, security hardening, doctor/onboard CLI, SSRF/DNS guards, MCP URI sandbox
- Phase B scaffolding: BullMQ workers (`packages/workers`, `apps/worker`), Zustand `packages/store`, Redis in compose
- LabWiki V1 research loop (`compendium research`), debate / watchlist / heal vault use cases
- Public-mode web auth (HMAC session), rate limits, opaque 5xx, CSP nonce, vault browser + Research page
- Product messaging: knowledge-compiler README, `docs/demo.md`, offline honesty on CLI/web
- Compile pipeline surfaces `title` + `mode` (`llm` | `passthrough`); persists `compileMode` in wiki frontmatter and journal meta
- Vault path badges (`raw` / `wiki` / `system`) and frontmatter `compileMode` badge when present
- Scripts: `vault-backup.sh`, e2e-spine, licenses:check, lighthouse baseline, multi-browser Playwright

### Changed
- Web ESLint uses native Next.js flat config (dropped FlatCompat / `@eslint/eslintrc`)
- `JobMessageSchema` includes `schemaVersion` (number, defaults to 1)
- Doctor bounds `docker info` so checks do not hang

### Security
- Middleware HMAC session verify + Secure cookie; trust-proxy gate for public mode
- Intake fetch timeout + SSRF DNS resolve; vault branch/merge mutex + path containment
- CI hard-fails prod audit + gitleaks; Docker healthcheck without curl
