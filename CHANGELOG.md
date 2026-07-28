# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - Unreleased

### Added
- Phase A public spine: CI, security hardening, doctor/onboard CLI, SSRF guard, MCP sandbox
- Phase B scaffolding: `packages/workers` (BullMQ queue definitions), `packages/store` (Zustand slices), `apps/worker` (BullMQ consumer)
- Redis service in docker-compose with healthcheck
- `scripts/vault-backup.sh` for git bundle backups
- Doctor check for Redis connectivity when `REDIS_URL` is set
- `compendium queue-compile` CLI command for async compile via BullMQ
- Job schemas with `schemaVersion` field on all queue payloads

### Changed
- `JobMessageSchema` now includes `schemaVersion` (number, defaults to 1)
