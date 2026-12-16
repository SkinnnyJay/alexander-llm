# Architecture

Markdown and git are the source of truth. Any database is a derived read model.

## Packages

Dependencies point inward only.

| Ring | Packages                                                                                  | Role                                            |
| ---- | ----------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 0    | `domain`, `contracts`, `errors`                                                           | Zod schemas, wire shapes, error codes           |
| 1    | `application`                                                                             | Use cases and port interfaces                   |
| 2    | `vault`, `intake`, `processing`, `retrieval`, `providers`, `config`, `logging`, `workers` | Implementations of the ports, plus support code |
| 3    | `apps/cli`, `apps/mcp`, `apps/web`, `apps/worker`                                         | Wiring and transport                            |

`packages/store` holds the Zustand slices used by the web app.

- `domain` and `contracts` do not import each other.
- `intake`, `processing` and `vault` do not import each other.
- Apps do not import other apps. Business logic belongs in use cases.
- Types come from Zod schemas with `z.infer`.

## Data flow

```
source -> intake -> raw/ -> processing -> wiki/ -> retrieval -> search, answer, debate
```

Intake fetches and normalizes a source, skips duplicates by content hash and commits it to `raw/`. Processing reads the raw file and commits a page to `wiki/`, using an LLM when one is configured.

## Vault

The vault is its own git repository, separate from this one (`labwiki/vault` by default).

```
raw/       normalized sources (src_<hash>.md)
wiki/      compiled pages: concepts, entities, syntheses, notebooks, runs
system/    index.md, log.md, journal.jsonl, sources.json, SCHEMA.md, AGENTS.md,
           watchlists.json and inbox-manifest.json once used
```

Writes are limited to these three directories and are serialized inside one process. Each page write is one commit. `system/journal.jsonl` is an append-only log with one JSON event per line.

## Retrieval

The default search reads `system/index.md`, then page frontmatter, then page bodies (wiki before raw). It matches the whole query as one case-insensitive substring. A Postgres full-text adapter exists for benchmarking (`pnpm bench:retrieval`, compose profile `fts`); the apps do not use it.

## Not implemented

- Page verification (`ProcessingPort.verifyPage`) is a stub that returns an error.
- Claim extraction and links between pages: compiled pages carry empty lists.
- Embedding or vector search.

## Trust model

The CLI, MCP server and web app are meant for local use. Public web access needs `COMP_PUBLIC_MODE=1`; see [Deploy and operations](deploy.md) and [SECURITY.md](../SECURITY.md).
