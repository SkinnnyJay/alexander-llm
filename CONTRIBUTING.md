# Contributing

Issues and pull requests are welcome. Pull requests need `pnpm lint`, `pnpm typecheck` and `pnpm test` to pass locally and are reviewed by the code owner. For anything large, open an issue first. By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md).

## Prerequisites

- Node 24 recommended; 22 or newer supported
- pnpm 9 or newer
- git
- Optional: Docker (LabWiki), Python 3.10 to 3.12 (MarkItDown)

```bash
pnpm install
pnpm setup:vault
```

## Checks before a pull request

```bash
pnpm test
pnpm typecheck
pnpm lint          # Biome, repeated-string check and Ruff (needs uv)
pnpm format:check
pnpm test:e2e:cli
```

Tests must run without API keys or network access.

## Architecture

Dependencies point inward only. Read [docs/architecture.md](docs/architecture.md) before adding a package or a port. CLI, MCP and web handlers parse input and call use cases; logic belongs in `packages/application`.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `<type>(<scope>): <summary>` in the imperative, under 72 characters. Types: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `ci`, `build`, `perf`. Keep each commit to one concern.

## Releasing

Maintainers cut a release with `pnpm release <patch|minor|major>`. It bumps every manifest at the current version, moves the `Unreleased` notes under the new version, and opens a `release/vX.Y.Z` pull request. Squash-merge it, then run `pnpm release --publish` to tag the commit and create the GitHub release. Add `--dry-run` to either step to print what it would do.

Report security problems as described in [SECURITY.md](SECURITY.md), not in public issues.
