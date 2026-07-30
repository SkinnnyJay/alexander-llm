# Compendium + LabWiki — Architecture

**Status:** As-built + roadmap  
**Canonical ops:** `README.md`, `TODOS.md`, `CLAUDE.md`

This document describes the intended ring architecture and data model. Packages marked **Future** are not in the tree yet — see `TODOS.md` Phases B–F.

**As-built today:** `domain`, `contracts`, `errors`, `application`, `vault`, `intake`, `processing`, `retrieval`, `providers`, `config`, `logging`, `apps/cli`, `apps/mcp`, `apps/web`. LabWiki research loop exists via `runResearch` + fixture smoke.

**Future (not yet wired end-to-end):** pgvector embeddings (D2, deferred until measured gap); cloud auth (E).

**Phase F (implemented):** debate (`debateQuestion` use case), watchlists (`listWatchlists`/`upsertWatchlist`/`runWatchlist`), self-heal (`healVault`). CLI: `debate`, `watchlist list|add|run`, `heal`. MCP: `debate`, `heal_vault`.

### Gate E — Public deploy, auth, rate limits

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Auth mechanism | Session cookie + env password (`COMP_WEB_AUTH_PASSWORD`) | KISS for self-host; no OAuth/Clerk/IdP complexity |
| Auth scope | Required only when `COMP_PUBLIC_MODE=1` | Local-only mode (default) keeps current localhost-only trust model |
| Login flow | POST `/api/auth/login` sets `HttpOnly` cookie; `/login` page; `/api/auth/logout` clears | Stateless HMAC-signed cookie — no server-side session store |
| Binding | Public mode binds `0.0.0.0`; local mode binds `127.0.0.1` (unchanged) | Prevents accidental exposure |
| Rate limiting | In-memory sliding window (60 req/min per IP) on `/api/search`, `/api/vault-tree`, `/api/vault-file` when public | Prevents abuse without external deps; resets on process restart (acceptable for self-host) |
| Deploy artifact | Multi-stage Dockerfile (`node:24-bookworm`) for `apps/web` | Standalone image; compose profile `public` |
| Secrets | `COMP_WEB_AUTH_PASSWORD` in env only; never baked into image; gitleaks in CI | Rotation = change env + restart |
| Feature flags | `COMP_PUBLIC_MODE`, `COMP_WEB_AUTH_PASSWORD` | Documented in `.env.example` |
| SLOs | `/api/health` 200 = ok; expected uptime for self-host documented in `docs/ops-slo.md` | Compose healthcheck hits this endpoint |

### Phase D1 — Postgres FTS (measured, not adopted)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Default retrieval | Local search ladder (ripgrep-style) | Zero-dependency, no external process, fast on small vaults |
| Postgres FTS | Available behind `DATABASE_URL` + `COMP_FTS_ENABLED=1` | `PostgresFtsAdapter` in `packages/retrieval`; same `RetrievalPort` interface |
| Schema | `pages` table with `tsvector` column + GIN index | Migration: `packages/retrieval/migrations/001-pages.sql` |
| Docker | `postgres:16-alpine` under `fts` compose profile | `docker compose --profile fts up -d` |
| Benchmark | `pnpm bench:retrieval` → `docs/perf-retrieval.md` | Compares both paths on fixture or real vault; writes timing table |
| Adopt when | FTS shows clear measured win on production vault (hundreds of pages) | Until then, local ladder is simpler, zero-infra, and fast enough |

### Phase D2 — Verifier/Challenger + pgvector (scaffold)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Verifier use case | `packages/application/src/use-cases/verify-answer.ts` | Challenges an answer using vault context; produces verdict (keep / revise / reject) with rationale |
| Deterministic path | Term-overlap scoring (Jaccard-like) | Zero-dependency, no LLM keys required; offline CI-safe |
| LLM judge path | Optional JSON judge when API keys present | Same pattern as `runResearch` judge; falls back to deterministic |
| CLI | `compendium verify -q "..." -a "..."` | Thin adapter; calls use case |
| MCP | `verify_answer` tool | Same thin wrapper |
| pgvector | **Deferred** — `COMP_PGVECTOR_ENABLED=0` in `.env.example` | Embeddings/pgvector not installed; adopt only when FTS shows a measured gap on real vault workloads |
| Adopt pgvector when | FTS recall measured < 70% on representative queries | Until then, ripgrep + optional FTS covers the use case |

### Gate B decisions (resolved)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Trust model | localhost-only until Gate E | No auth, no public exposure; documented |
| Client store | `packages/store` — Zustand slices | Minimal typed slices; web imports optionally |
| Job queue | BullMQ 5.x via `packages/workers` (Ring 2) | `schemaVersion` on all payloads; schemas in contracts |
| Redis | docker-compose service with healthcheck | `REDIS_URL` env; doctor warns when unreachable |
| Vault backup | `scripts/vault-backup.sh` (git bundle) | doctor warns if no remote configured |
| Semver | 0.1.0 + CHANGELOG.md | Keep Unreleased section; bump on release |

---

## 1. Overview

One monorepo, two named pillars:

| Pillar | Role |
|--------|------|
| **Compendium** | Knowledge spine: git-backed vault, ingest, compile, index/log, retrieval, MCP/CLI/web, merge policy |
| **LabWiki** | First workload on the spine: `research.yaml` → patch → Docker run → metric → judge → archivist writes experiment memory into the wiki |

The system is **compiler-first, loop second**. LabWiki lands at V1 once the spine (vault, intake, processing, git journal) is real. Compendium gives LabWiki a home that does not fight the content model; LabWiki gives Compendium a concrete, demo-able workload.

**Core rule:** Markdown + git is the canonical truth. Any database is a derived read-model, never the source of truth.

---

## 2. Package Graph & Dependency Rules

Dependencies flow **inward only**. No package in an inner ring imports from an outer ring.

```
Ring 0 — Primitives (no internal deps)
  packages/domain       — Zod entity schemas, z.infer<> types, pure business rules
  packages/contracts    — Zod wire schemas: HTTP bodies, MCP args, queue messages, CLI inputs
  packages/errors       — typed error hierarchy (AppError base, domain/infra/transport subtypes)

Ring 1 — Application (imports Ring 0 only)
  packages/application  — use-case orchestrators; port interfaces (VaultPort, IntakePort, …)
                          application never imports Ring 2

Ring 2 — Infrastructure (imports Ring 0 + Ring 1)
  packages/vault / intake / processing / retrieval / providers / config / logging
  packages/store        — Zustand slices (Phase B)
  packages/workers      — BullMQ queue definitions, typed payloads (Phase B)

Ring 3 — Adapters
  apps/cli, apps/mcp, apps/web — DI wiring
  apps/worker           — BullMQ consumer (Phase B)
```

### Hard dependency rules

1. `packages/domain` and `packages/contracts` never import each other — they are siblings
2. `packages/application` is the only place that imports both domain and contracts; it defines port interfaces that Ring 2 implements
3. `packages/intake`, `packages/processing`, and `packages/vault` never import each other directly — they depend on ports from `application`
4. DI happens at Ring 3 adapters only
5. No adapter imports another adapter
6. `packages/store` (when added) imports application, never vault/intake/processing directly
7. No adapter defines a raw shape from scratch — shapes derive from domain or contracts

---

## Historical note

Original design dated 2026-04-05. The long POC scaffold checklist was removed; status lives in git and `TODOS.md`. Sections below retain type schemas and journal grammar for implementers.

---

## 3. Type System — Zod All The Way Down

`z.infer<>` replaces hand-written interfaces everywhere. No shape is defined twice. No function takes loose positional arguments.

### 3.1 Base entity envelope (`packages/domain`)

Every domain entity carries provenance metadata.

```typescript
const EntityMetaSchema = z.object({
  id:          z.string(),           // prefixed: src_, pg_, clm_, run_, tsk_
  kind:        z.string(),
  version:     z.number().int(),     // increments on every mutation
  createdAt:   z.string().datetime(),
  updatedAt:   z.string().datetime(),
  commitHash:  z.string().optional(), // git SHA of last write
  sourceIds:   z.array(z.string()),   // provenance chain
})

// Minimal POC entity schemas — all extend EntityMetaSchema
const SourceSchema = EntityMetaSchema.extend({
  kind:        z.literal("source"),
  uri:         z.string(),
  contentHash: z.string(),           // sha256 — immutability proof
  rawPath:     z.string(),           // vault-relative: raw/<sourceId>.md (e.g. raw/src_a1b2c3.md)
  status:      z.enum(["raw", "normalized", "compiled", "error"]),
  tags:        z.array(z.string()),
})

const PageSchema = EntityMetaSchema.extend({
  kind:        z.enum(["entity", "concept", "synthesis", "notebook", "run"]), // NOT "source" — see §3.1.1
  title:       z.string(),
  vaultPath:   z.string(),           // vault-relative: wiki/<kind>/<id>.md
  status:      z.enum(["draft", "compiled", "verified", "stale"]),
  claimIds:    z.array(z.string()), // currently always [] — claim extraction not implemented yet
  backlinks:   z.array(z.string()),
  compileMode: z.enum(["llm", "passthrough"]).optional(), // written on compile; optional for older pages
})
// compileMode on pages = persisted form of compile response `mode` (CLI/MCP return `mode`)

const ClaimSchema = EntityMetaSchema.extend({
  kind:        z.literal("claim"),
  pageId:      z.string(),           // pg_ parent page
  statement:   z.string(),
  confidence:  z.enum(["high", "medium", "low", "hypothesis"]),
  evidence:    z.array(z.string()),  // src_ ids
})

export type Source = z.infer<typeof SourceSchema>
export type Page   = z.infer<typeof PageSchema>
export type Claim  = z.infer<typeof ClaimSchema>
```

#### §3.1.1 — Source vs Page distinction

`Source` (prefix `src_`) is an **immutable raw artifact** — the normalized markdown written to `vault/raw/`. It is never updated; a new `Source` is created if the content hash changes.

`Page` (prefix `pg_`) is a **compiled wiki page** written to `vault/wiki/`. A page is always derived from one or more sources. Page kinds (`entity`, `concept`, `synthesis`, `notebook`, `run`) describe how the content was compiled. `kind: "source"` does not exist on `Page` — a `Page` compiled from a single source is `kind: "concept"` or `kind: "entity"` depending on content. This avoids ambiguity between the raw artifact and its compiled representation.

**Notebook pages** use `kind: "notebook"` on `PageSchema` and the `pg_` prefix. The `nb_` ID prefix in §9 is reserved for future standalone notebook entities that may diverge from `PageSchema` (e.g. V1 LabWiki experiment notebooks). At POC and MVP, notebooks are `pg_` pages with `kind: "notebook"`.

### 3.2 Error hierarchy (`packages/errors`)

Defined here, re-exported once into `packages/contracts` for use in `ServiceOutputSchema`. Never duplicated.

```typescript
const AppErrorSchema = z.object({
  code:    z.string(),              // e.g. "VAULT_WRITE_FAILED", "INTAKE_DUPLICATE"
  kind:    z.enum(["domain", "infra", "transport", "validation"]),
  message: z.string(),
  context: z.record(z.unknown()).optional(),
  cause:   z.string().optional(),  // stringified original error
})

export type AppError = z.infer<typeof AppErrorSchema>
```

### 3.3 Operation envelope (`packages/contracts`)

Every service call is wrapped. No function takes more than one argument.

```typescript
const ServiceInputSchema = <T extends z.ZodTypeAny>(payload: T) =>
  z.object({
    requestId:   z.string().uuid(),
    requestedAt: z.string().datetime(),
    actor:       z.enum(["cli", "mcp", "web", "worker", "agent"]),
    traceId:     z.string().optional(),
    payload,
  })

const ServiceOutputSchema = <T extends z.ZodTypeAny>(data: T) =>
  z.discriminatedUnion("ok", [
    z.object({
      ok:          z.literal(true),
      data,
      requestId:   z.string().uuid(),
      respondedAt: z.string().datetime(),
      durationMs:  z.number(),
    }),
    z.object({
      ok:          z.literal(false),
      error:       AppErrorSchema,
      requestId:   z.string().uuid(),
      respondedAt: z.string().datetime(),
      durationMs:  z.number(),
    }),
  ])
```

No function throws for expected errors — it returns `{ ok: false, error }`.

### 3.4 Queue message envelope (`packages/contracts`)

```typescript
const JobMessageSchema = <T extends z.ZodTypeAny>(payload: T) =>
  z.object({
    jobId:       z.string().uuid(),
    queue:       z.string(),
    enqueuedAt:  z.string().datetime(),
    startedAt:   z.string().datetime().optional(),
    completedAt: z.string().datetime().optional(),
    actor:       z.enum(["cli", "mcp", "web", "worker", "agent"]),
    payload,
  })
```

### 3.5 Journal entry envelope (`packages/contracts`)

```typescript
const JournalEntrySchema = z.object({
  eventId:     z.string().uuid(),
  eventKind:   z.string(),           // "intake.normalize" | "processing.compile" | ...
  entityId:    z.string(),
  occurredAt:  z.string().datetime(), // when the event happened
  committedAt: z.string().datetime(), // when vault wrote it
  commitHash:  z.string().optional(),
  summary:     z.string(),
  meta:        z.record(z.unknown()).optional(),
})
```

`occurredAt` vs `committedAt` distinction: workers may batch-commit multiple events; each event keeps its own `occurredAt`.

### 3.6 Type location rules

| What | Package | Pattern |
|------|---------|---------|
| Entity fields + business invariants | `packages/domain` | `EntityMetaSchema.extend({...})` |
| Error hierarchy | `packages/errors` | `AppErrorSchema` — re-exported into contracts |
| Transport/wire shapes | `packages/contracts` | `ServiceInputSchema(payload)` |
| Port interfaces | `packages/application` | `VaultPort`, `IntakePort`, `ProcessingPort` |
| Use-case I/O | `packages/application` | derived from contracts + domain |
| Zustand slice state | `packages/store` | `z.infer<typeof ServiceOutputSchema(...)>` — derived from contracts |
| Queue payloads | `packages/contracts` | `JobMessageSchema(payload)` |

---

## 4. Intake / Processing / Vault Contracts

Three separate packages, forward-only data flow. `packages/intake` and `packages/processing` never import `packages/vault` directly — they depend on the `VaultPort` interface defined in `packages/application`. Adapters inject the real `packages/vault` implementation at startup.

### 4.0 Port interfaces (`packages/application`)

`ServiceOutput<T>` is a TypeScript type alias derived from the Zod schema:

```typescript
// packages/contracts/src/types.ts
type ServiceOutput<T> = z.infer<ReturnType<typeof ServiceOutputSchema<z.ZodType<T>>>>
```

All port method input/output types are `z.infer<>` from their corresponding schemas in `packages/contracts`. Port interfaces only use those types — no raw primitives.

**Vault port input schemas** (all in `packages/contracts/src/vault.ts`):

```typescript
const ReadRawInputSchema    = ServiceInputSchema(z.object({
  sourceId: z.string(),              // vault resolves rawPath = "raw/" + sourceId + ".md" (e.g. "raw/src_a1b2c3.md")
}))
const ReadPageInputSchema   = ServiceInputSchema(z.object({
  pageId:    z.string(),
  vaultPath: z.string(),             // caller provides full vault-relative path (e.g. "wiki/concepts/pg_abc123.md")
  // vaultPath is available from prior CompileOutput or sourced from sources.json/index.md
}))

const WriteRawInputSchema   = ServiceInputSchema(z.object({
  content:     z.string(),
  contentHash: z.string(),
  sourceId:    z.string(),           // vault writes to raw/<sourceId>.md and updates sources.json — both in one commit
  uri:         z.string(),           // for sources.json metadata entry
  message:     z.string(),           // structured commit message
  branch:      z.string().default("main"),
  // filename is NOT in the schema — path is always "raw/" + sourceId + ".md" (invariant §9)
}))
// vault.writeRaw commits: raw/<sourceId>.md + system/sources.json update in ONE commit

const WritePageInputSchema  = ServiceInputSchema(z.object({
  pageId:    z.string(),
  pageKind:  z.enum(["entity", "concept", "synthesis", "notebook", "run"]),
  vaultPath: z.string(),             // caller provides full vault-relative path: wiki/concepts/pg_xxx.md
  content:   z.string(),
  message:   z.string(),
  branch:    z.string().default("main"),
}))

const AppendJournalInputSchema = ServiceInputSchema(z.object({
  entries: z.array(JournalEntrySchema).min(1),  // one or more; vault commits all in one batch commit
  message: z.string().optional(),               // overrides auto-generated commit message if provided
}))

const BranchInputSchema     = ServiceInputSchema(z.object({ name: z.string(), from: z.string().default("main") }))
const MergeInputSchema      = ServiceInputSchema(z.object({ from: z.string(), into: z.string(), message: z.string() }))
const DiffInputSchema       = ServiceInputSchema(z.object({ from: z.string(), to: z.string() }))
```

**Port interfaces** (`packages/application/src/ports.ts`):

```typescript
type ReadRawInput    = z.infer<typeof ReadRawInputSchema>
type ReadPageInput   = z.infer<typeof ReadPageInputSchema>
// ... (one type alias per schema, named by dropping Schema suffix)

interface VaultPort {
  readRaw(input: ReadRawInput):           Promise<ServiceOutput<{ content: string; rawPath: string }>>
  readPage(input: ReadPageInput):         Promise<ServiceOutput<{ content: string; vaultPath: string }>>
  writeRaw(input: WriteRawInput):         Promise<ServiceOutput<{ commitHash: string; vaultPath: string }>>
  writePage(input: WritePageInput):       Promise<ServiceOutput<{ commitHash: string; vaultPath: string }>>
  appendJournal(input: AppendJournalInput): Promise<ServiceOutput<{ commitHash: string; entriesWritten: number }>>
  branch(input: BranchInput):             Promise<ServiceOutput<{ ref: string }>>
  merge(input: MergeInput):               Promise<ServiceOutput<{ commitHash: string }>>
  diff(input: DiffInput):                 Promise<ServiceOutput<{ fromCommit: string; toCommit: string; files: FileDiff[]; summary: { filesChanged: number; additions: number; deletions: number } }>>
}

interface IntakePort {
  normalizeSource(input: NormalizeInput): Promise<ServiceOutput<NormalizeData>>
}

interface ProcessingPort {
  compilePage(input: CompileInput):       Promise<ServiceOutput<CompileData>>
  // STUB — FUTURE(D2): always returns NOT_IMPLEMENTED; not called by CLI/MCP/web production paths
  verifyPage(input: VerifyInput):         Promise<ServiceOutput<VerifyData>>
}
```

### 4.1 Vault — storage primitive

Vault is the only package that touches git. It implements `VaultPort`. It never interprets content — it reads and writes bytes + git metadata.

**Exposed interface (implements VaultPort):**
- `readRaw(input)` — read a raw file by sourceId (vault resolves path as raw/<sourceId>.md)
- `readPage(input)` — read a wiki page by pageId + vaultPath (caller supplies path)
- `writeRaw(input)` → `{ commitHash, vaultPath }` — every write produces one commit
- `writePage(input)` → `{ commitHash, vaultPath }` — every write produces one commit
- `appendJournal(input)` → `{ commitHash }` — one commit per call by default; batch mode flushes multiple entries in one commit (all entries in the batch share the same `commitHash` and `committedAt`)
- `branch(input)` — create a branch from a base ref
- `merge(input)` — merge a branch into a target
- `diff(input)` — return structured diff between two refs

**Journal commit granularity rule:** Each `writeRaw` / `writePage` = exactly one git commit. `appendJournal` always receives an array of `JournalEntrySchema` objects and writes them all in one commit. Callers accumulate entries before calling; vault never auto-batches across calls. All entries in one `appendJournal` call share the same `commitHash` and `committedAt`; each entry retains its own `occurredAt`.

**journal.jsonl format:** NDJSON — one JSON object per line, each matching `JournalEntrySchema`. No multi-line JSON. Lines are append-only; never rewritten. For every domain write (`writeRaw`, `writePage`), the caller makes a separate follow-up `appendJournal` call — two distinct git commits. The `commitHash` on each `JournalEntrySchema` entry refers to the domain write commit (not the journal commit). The order of lines in `journal.jsonl` matches git commit order for that file.

### 4.2 Intake — raw zone

Intake owns `vault/raw/`. It implements `IntakePort`. Its job ends when a normalized raw file is committed and a journal entry appended. It never calls Processing. It calls vault exclusively via the injected `VaultPort`.

**Exposed interface:**
- `normalizeSource(input: NormalizeInput)` → `NormalizeOutput`

```typescript
NormalizeInputSchema = ServiceInputSchema(z.object({
  uri:      z.string(),
  tags:     z.array(z.string()).optional(),
  priority: z.enum(["high", "normal", "low"]).default("normal"),
}))

NormalizeOutputSchema = ServiceOutputSchema(z.object({
  sourceId:    z.string(),        // src_<hash>
  contentHash: z.string(),
  rawPath:     z.string(),        // vault-relative: raw/<sourceId>.md (e.g. raw/src_a1b2c3.md)
  commitHash:  z.string(),
  isDuplicate: z.boolean(),
  suggestedPageKind: z.enum(["entity", "concept", "synthesis", "notebook"]),
  // "run" and compiler-only kinds are set by processing, not intake
  // "source" is never a page kind — a Source is always a raw artifact (src_), not a wiki page
}))
```

**Internal steps (not exposed):**
1. Fetch/read raw content
2. Normalize to markdown (MarkItDown → Pandoc fallback)
3. Compute `contentHash` — skip if duplicate
4. Call `vault.writeRaw()` → get `commitHash`
5. Call `vault.appendJournal({ eventKind: "intake.normalize", ... })`
6. Return `NormalizeOutput`

### 4.3 Processing — wiki zone

Processing owns `vault/wiki/`. It implements `ProcessingPort`. It reads raw files and writes pages via the injected `VaultPort`. It never writes to `raw/` and never calls Intake.

**Exposed interface:**
- `compilePage(input: CompileInput)` → `CompileOutput`
- `verifyPage(input: VerifyInput)` → `VerifyOutput` — **stub** (Future D2); returns `NOT_IMPLEMENTED` error; do not call from product paths
- `compileRun(input: CompileRunInput)` → `CompileRunOutput` *(V1+)*

```typescript
CompileInputSchema = ServiceInputSchema(z.object({
  sourceId:   z.string(),
  pageKind:   z.enum(["entity", "concept", "synthesis", "notebook", "run"]),
  // "source" is not a valid pageKind — Source entities live in raw/ as src_ IDs, never compiled to wiki/
  // "run" is valid here but only used by LabWiki (V1+); processing must reject it at POC stage
  branch:     z.string().default("main"),
  force:      z.boolean().default(false),
  // rawContent is NOT in the input schema — processing.compilePage reads it from vault internally
  // via its injected VaultPort using vault.readRaw({ sourceId }) — path resolved as raw/<sourceId>.md
}))

CompileOutputSchema = ServiceOutputSchema(z.object({
  pageId:       z.string(),        // pg_<hash>
  title:        z.string(),
  vaultPath:    z.string(),
  commitHash:   z.string(),
  claimIds:     z.array(z.string()), // always [] until claim extraction ships
  backlinks:    z.array(z.string()), // FUTURE: cross-page linking
  indexUpdated: z.boolean(),
  logUpdated:   z.boolean(),
  mode:         z.enum(["llm", "passthrough"]), // transient; persisted as page frontmatter compileMode
}))
// mode=llm when provider succeeds; otherwise passthrough (raw copied into wiki/)

VerifyInputSchema = ServiceInputSchema(z.object({
  pageId: z.string(),
  checks: z.array(z.enum(["schema", "provenance", "deterministic"])).default(["schema", "provenance"]),
}))

// Shared — defined once in contracts, not inlined
const VerificationFailureSchema = z.object({
  check:  z.string(),
  reason: z.string(),
})

VerifyOutputSchema = ServiceOutputSchema(z.object({
  passed:   z.boolean(),
  failures: z.array(VerificationFailureSchema),
}))
```

### 4.4 Forward-only data flow

```
External input
    │
    ▼
apps/* (CLI / MCP / Web / Worker)
    │  ServiceInputSchema(payload)
    ▼
packages/application  (use-case orchestrator)
    │
    ├──▶ packages/intake      → vault.writeRaw()   → git commit on raw/
    │         │
    │         └──▶ queue: CompileJob (via contracts)
    │
    ├──▶ packages/processing  → vault.writePage()  → git commit on wiki/
    │         │
    │         └──▶ vault.appendJournal()            → git commit on log.md + journal.jsonl
    │
    └──▶ packages/vault       (git primitives only)
```

No arrows point backward or sideways between Intake, Processing, and Vault.

---

## 5. Git Journal Model

### 5.1 Vault folder layout

```
vault/
  raw/                          # immutable, content-addressed
    src_a1b2c3.md
  wiki/
    concepts/                   # pg_*.md with kind: "concept"
    entities/                   # pg_*.md with kind: "entity"
    syntheses/                  # pg_*.md with kind: "synthesis"
    notebooks/                  # pg_*.md with kind: "notebook"
    runs/                       # pg_*.md with kind: "run" (LabWiki, V1+)
  system/
    index.md                    # table of contents, auto-maintained
    log.md                      # append-only human-readable journal
    journal.jsonl               # append-only machine-readable journal
    sources.json                # sourceId → { contentHash, rawPath } metadata index (POC; replaced by DB at MVP)
    AGENTS.md
    SCHEMA.md
```

`PageSchema.vaultPath` pattern: `wiki/<kind>s/<id>.md` (kind is singularized in the schema field value, pluralized on disk). For example: `kind: "concept"` → `wiki/concepts/pg_abc123.md`.

### 5.2 Commit message convention

**Grammar (UTF-8, subject line ≤ 72 chars):**
```
<eventKind>(<entityId>): <summary>
\n
actor: <actor>
requestId: <uuid>
occurredAt: <ISO8601>
```

For system events with no single entity (`system.index`, `system.journal`), omit the parenthetical:
```
system.index: 14 pages indexed
```

For merge commits (two parents), use:
```
vault.merge(<from> → <into>): <summary>
```

All `key: value` body fields are required for domain event commits. For system/maintenance commits (`system.index`, `vault.merge`), `requestId` is optional.

| Prefix | Zone | Example |
|--------|------|---------|
| `intake.normalize` | Intake | `intake.normalize(src_a1b2): PDF → raw markdown` |
| `intake.dedupe` | Intake | `intake.dedupe(src_a1b2): duplicate, skipped` |
| `processing.compile` | Processing | `processing.compile(pg_llm_wiki): concept page updated` |
| `processing.verify` | Processing | `processing.verify(pg_llm_wiki): 3 checks passed` |
| `labwiki.patch` | LabWiki (V1+) | `labwiki.patch(run_exp_001): applied patch v1` |
| `labwiki.result` | LabWiki (V1+) | `labwiki.result(run_exp_001): score 0.72, below baseline` |
| `vault.merge` | Vault | `vault.merge(run/exp-001 → main): metric improved 0.72→0.81` |
| `vault.branch` | Vault | `vault.branch(run/exp-002): from main` |
| `system.index` | Vault | `system.index: 14 pages indexed` |
| `system.journal` | Vault | `system.journal: 3 events flushed` |

`git log --oneline --grep="processing.compile"` is a full compile history — no DB required.

### 5.3 Branch model for research runs (LabWiki, V1+)

Every research run gets its own branch. Nothing touches `main` until it passes the judge.

```
main
  └── run/exp-001
        ├── vault.branch(run/exp-001)
        ├── processing.compile(run_exp_001): initial notebook
        ├── labwiki.patch(run_exp_001): applied patch v1
        ├── labwiki.result(run_exp_001): score 0.72, below baseline
        └── (discarded — branch kept for history, never merged)

  └── run/exp-002
        ├── vault.branch(run/exp-002)
        ├── labwiki.patch(run_exp_002): applied patch v2
        ├── labwiki.result(run_exp_002): score 0.81, improved
        └── vault.merge(run/exp-002 → main): metric improved
```

Failed runs are never deleted. `git log --all` is the full experiment history.

### 5.4 Reconstructing history from git alone

```bash
git log --oneline vault/system/journal.jsonl  # all events in order
git log --oneline --grep="intake\."           # full intake history
git log --oneline --all -- vault/wiki/concepts/pg_llm_wiki.md  # entity history
```

The DB (if present) is always a derived read-model.

---

## 6. POC → V3 Build Sequence

The skeleton ships first and is never thrown away. Each stage adds capability to the same package graph.

### POC — skeleton with one working slice

**Goal:** Prove layer contracts work end-to-end. One source in, one page out, git commit visible.

Ships:
- Monorepo scaffold: all packages created, dependency rules enforced
- `packages/errors` — base error hierarchy
- `packages/domain` — `EntityMetaSchema`, `SourceSchema`, `PageSchema`, `ClaimSchema`
- `packages/contracts` — `ServiceInputSchema`, `ServiceOutputSchema`, `JobMessageSchema`, `JournalEntrySchema`
- `packages/vault` — `readRaw`, `readPage`, `writeRaw`, `writePage`, `appendJournal`, `branch`, `merge`, `diff` (via `simple-git`)
- `packages/intake` — normalize one source type (URL → markdown)
- `packages/processing` — compile one page kind (`concept`)
- `packages/application` — `ingestSource`, `compilePage` use cases
- `apps/cli` — `ingest <url>` and `compile <sourceId>` commands

Deferred: web UI, BullMQ, MCP, Zustand, providers, LabWiki loop, search

**Exit criteria:** `cli ingest <url>` → raw committed → `cli compile src_xxx` → wiki page committed → `git log` shows structured commits → `journal.jsonl` has two entries

**POC call sequence (synchronous — no queue):**
```
cli ingest <url>
  → application.ingestSource({ requestId, actor: "cli", payload: { uri } })
    → intake.normalizeSource(input)       // fetches, normalizes, hashes
      → vault.writeRaw(input)             // git commit: intake.normalize(src_xxx): ...
      → vault.appendJournal([entry])      // git commit: system.journal: 1 event flushed
    → returns { sourceId, rawPath, contentHash, commitHash }
    // vault.writeRaw also atomically updated vault/system/sources.json in the same commit

cli compile <sourceId>
  → application.compilePage({ requestId, actor: "cli", payload: { sourceId, pageKind: "concept" } })
    // sourceId encodes contentHash (§9), so no external lookup needed
    → processing.compilePage(input)       // receives { sourceId, pageKind }
      // vault resolves rawPath = "raw/" + sourceId + ".md" internally (e.g. raw/src_a1b2c3.md)
      → vault.readRaw({ sourceId }) // reads raw file via VaultPort; vault resolves rawPath deterministically
      → LLM/rule compile → markdown page
      → vault.writePage(input)            // git commit 1: processing.compile(pg_xxx): ...
      → vault.appendJournal([entry])      // git commit 2: system.journal: 1 event flushed
    → returns { pageId, vaultPath, commitHash }
```

`vault/system/sources.json` is a simple `{ [sourceId]: { contentHash, rawPath, createdAt } }` map. It is committed by vault inside the same `writeRaw` call — not a separate commit. It acts as the POC metadata index; replaced by a proper DB read-model at MVP.

Queue arrows in the data flow diagram (§4.4) are **MVP+**. At POC, application calls intake and processing synchronously.

---

### MVP — workers, web, MCP

Adds:
- `packages/workers` — BullMQ job schemas, typed payloads from contracts
- `packages/providers` — AI SDK wrapper, provider routing
- `packages/store` — Zustand slices: `vaultSlice`, `queueSlice`, `pageSlice`
- `apps/worker` — BullMQ consumer
- `apps/web` — read-only dashboard: pages, queue status, journal
- `apps/mcp` — `search_wiki`, `ingest_source`, `enqueue_compile` + `wiki://` resources
- Docker Compose: app + Redis + worker

**Exit criteria:** Ingest triggered from MCP → job queued → worker processes → page compiled → web shows result

---

### V1 — LabWiki loop + typed research runs

Adds:
- `packages/domain` — `ResearchRunSchema`, `HypothesisSchema`, `ExperimentSchema`
- `packages/processing` — `compileRun`, `compileNotebook`
- `packages/application` — `startResearchRun`, `recordResult`, `judgeRun`, `mergeRun`
- `apps/worker` — `PatchJob`, `DockerRunJob`, `JudgeJob`, `ArchivistJob`
- `apps/web` — runs dashboard: branches, scores, best patch, hypotheses, contradictions
- `research.yaml` schema in contracts, branch-per-run model

**Exit criteria:** `research.yaml` → patch → Docker run → metric → judge → wiki updated on branch → merge or discard in git log

---

### V2 — verifier/challenger + rich ingest + search

Adds:
- `packages/intake` — PDF (MarkItDown), YouTube, repo crawl collectors
- `packages/processing` — `VerifierJob`, `ChallengerJob` (finds contradictions, stale claims)
- `packages/retrieval` — search ladder: `index.md` → frontmatter → backlinks → ripgrep → Postgres FTS
- `apps/web` — verifier results, contradiction viewer, claim graph
- Scheduled nightly lint pass
- `packages/store` — `searchSlice`, `verifySlice`

**Exit criteria:** 50+ page vault, search returns ranked results, verifier flags contradictions, scheduler runs nightly

---

### V3 / Phase F — debate + watchlists + self-heal (scaffolded)

Implemented (Phase F scaffold):
- `packages/application` — `debateQuestion`: retrieve context, produce pro/con + synthesis (offline stub or LLM)
- `packages/application` — `listWatchlists` / `upsertWatchlist` / `runWatchlist`: stored in `system/watchlists.json` via VaultPort
- `packages/application` — `healVault`: repair missing skeleton files (`system/index.md`, `journal.jsonl`, `sources.json`, `log.md`)
- `packages/contracts` — `DebatePayloadSchema`, `DebatePositionSchema`, `WatchlistSchema`
- `apps/cli` — `debate -q "…"`, `watchlist list|add|run`, `heal`
- `apps/mcp` — `debate`, `heal_vault` tools
- Tests: offline deterministic for all three features

Deferred to full V3:
- `packages/intake` — watchlist collectors: RSS, GitHub issues, arXiv, changelog feeds
- `packages/processing` — auto-recompile on source update, merge-policy enforcement
- `apps/web` — debate view, watchlist manager, contradiction resolution queue
- `packages/providers` — cost/quality routing per job type

**Exit criteria:** Watchlist fires → intake → recompile → verifier diffs → contradiction surfaced → debate loop proposes resolution on branch

---

## 7. POC Tooling

Locked for POC. Everything else is deferrable.

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Package manager | `pnpm` workspaces | fast, workspace-native, lockfile stable |
| Runtime | `tsx` for CLI dev | fast TypeScript execution without separate build step |
| Monorepo tool | `pnpm` workspaces + `tsconfig` project references | no extra tooling until build times require Turborepo |
| Test framework | `vitest` | TypeScript-native, fast, works with Zod and DI patterns |
| Minimum test bar | Contract tests on all Zod schemas; golden-file test for one compiled page; unit tests for `VaultPort` implementation |
| Vault git backend | `simple-git` | TypeScript-first, well-maintained, covers all needed ops |
| Normalization | `@microsoft/markitdown` → `pandoc` fallback | covers PDF, HTML, Office; Pandoc handles edge cases |
| Normalization failure | Return `{ ok: false, error: { code: "NORMALIZE_FAILED", kind: "infra" } }` — never throw |

---

## 8. Hard Deferral List

Never built early, regardless of stage:

- No Neo4j / graph DB (graph is derived from markdown links)
- No Kubernetes (Docker Compose until V3+)
- No custom mobile app
- No 12-agent swarm
- No direct writes to `main` from any agent
- No separate vector DB before ripgrep + Postgres FTS hits a real wall
- No LangGraph until typed workflows genuinely cannot express the complexity

---

## 9. ID Strategy

| Prefix | Entity | Generation rule |
|--------|--------|----------------|
| `src_` | Immutable sources | `"src_" + sha256(content).slice(0, 12)` — **deterministic from content** |
| `pg_` | Canonical wiki pages | `"pg_" + sha256(pageKind + title + sourceIds.join(",")).slice(0, 12)` |
| `clm_` | Claims | `"clm_" + sha256(pageId + statement).slice(0, 12)` |
| `nb_` | Standalone notebooks (V1+) | reserved; POC/MVP notebooks use `pg_` with `kind: "notebook"` |
| `run_` | Research runs (V1+) | `"run_" + timestamp + random suffix` |
| `tsk_` | Queued work items | UUID |

**Key invariant:** `sourceId = "src_" + sha256(content).slice(0, 12)` means vault can always resolve the raw file path from `sourceId` alone: `rawPath = "raw/" + sourceId + ".md"` (e.g. `raw/src_a1b2c3.md`). Processing calls `vault.readRaw({ payload: { sourceId } })` — vault handles path resolution internally. No external hash lookup or `sources.json` read required at compile time.

---

## 10. Truth Gates (Processing Verification)

Three gates, in order:

1. **Structural** — schema valid, no broken refs, all `sourceIds` resolve, `index.md` and `log.md` updated
2. **Provenance** — every meaningful claim has evidence, contradictions linked not hidden, stale claims marked stale
3. **Deterministic** — formulas/units compare, derived values recomputed, notebook artifacts reproducible

Anything not cited, calculated, compared, or reproduced is labeled `hypothesis`, not truth.

---

## 11. Structured Diffs

Every vault write is a git commit, so diffs between any two states are available for free. `VaultPort.diff` returns a structured type — not a raw string — so the application layer, web UI, and LabWiki judge can all consume it programmatically.

```typescript
// packages/contracts/src/vault.ts

const FileDiffSchema = z.object({
  vaultPath:  z.string(),             // e.g. "wiki/concepts/pg_llm_wiki.md"
  status:     z.enum(["added", "modified", "deleted", "renamed"]),
  additions:  z.number(),
  deletions:  z.number(),
  patch:      z.string(),             // unified diff for this file
  before:     z.string().optional(),  // full content before (populated when requested)
  after:      z.string().optional(),  // full content after (populated when requested)
})

const DiffOutputSchema = ServiceOutputSchema(z.object({
  fromCommit: z.string(),
  toCommit:   z.string(),
  files:      z.array(FileDiffSchema),
  summary:    z.object({
    filesChanged: z.number(),
    additions:    z.number(),
    deletions:    z.number(),
  }),
}))
```

**Uses:**
- Compile operation → `vault.diff({ from: prevCommit, to: newCommit })` → web UI shows what changed
- Journal entry `meta` can include `{ filesChanged, additions, deletions }` from the diff summary
- LabWiki judge compares `run/exp-xxx` branch against `main` with a structured diff to decide keep/discard
- Any adapter can reconstruct "what happened" from git alone without reading the DB

---

## 12. Setup & Initialization

### 12.1 Two separate git repositories

The vault is a **standalone git repository**, independent of the monorepo. They never share history.

| Repo | Root | Purpose |
|------|------|---------|
| Monorepo | `/alexander-llm/` | Source code, packages, apps, specs, tooling |
| Vault | `/alexander-llm/labwiki/vault/` (default) | Raw sources, wiki pages, journal — all vault content |

The monorepo `.gitignore` ignores `*/vault/` entirely. The vault git repo has its own commits, branches, author config, and `.gitignore`. `packages/vault` uses `simple-git` instantiated at `VAULT_PATH`, not at the monorepo root.

### 12.2 Environment configuration

```bash
# .env (monorepo root — gitignored)
VAULT_PATH=./labwiki/vault          # absolute or monorepo-relative path to vault git repo
VAULT_AUTHOR_NAME="Compendium Agent"
VAULT_AUTHOR_EMAIL="agent@compendium.local"

# Optional overrides
VAULT_DEFAULT_BRANCH=main
VAULT_REMOTE=                       # empty = local only; set to push to remote (Gitea, GitHub, etc.)
```

`packages/vault` reads `VAULT_PATH` at startup and validates that it points to a valid git repo (or throws a clear `AppError` with `code: "VAULT_NOT_INITIALIZED"`).

### 12.3 `scripts/setup-vault.ts`

Idempotent — safe to run multiple times. Checks before each step.

```
Steps:
1. Resolve VAULT_PATH (create directory if not exists)
2. Check if already a git repo (git rev-parse --git-dir)
   → if yes, skip to step 5
3. git init --initial-branch=main
4. git config user.name  $VAULT_AUTHOR_NAME
   git config user.email $VAULT_AUTHOR_EMAIL
5. Create folder skeleton (skip if exists):
     vault/raw/
     vault/wiki/concepts/
     vault/wiki/entities/
     vault/wiki/syntheses/
     vault/wiki/notebooks/
     vault/wiki/runs/          (stub only — LabWiki V1+)
     vault/system/
6. Write initial system files (skip if exist):
     vault/system/index.md       — "# Index\n\n_No pages yet._"
     vault/system/log.md         — "# Log\n\n_No entries yet._"
     vault/system/journal.jsonl  — empty file
     vault/system/sources.json   — {}
     vault/system/AGENTS.md      — agent instructions template
     vault/system/SCHEMA.md      — schema reference template
     vault/.gitignore            — ignore *.lock, .DS_Store, tmp/
7. If no commits yet: git add -A && git commit -m "system.init: vault skeleton"
8. Print: "Vault ready at <VAULT_PATH> (HEAD: <sha>)"
```

### 12.4 `scripts/setup.ts`

Monorepo-level bootstrap. Run once after cloning. Calls `setup-vault` as a step.

```
Steps:
1. Check Node/pnpm/bun version requirements
2. pnpm install (install all workspace deps)
3. Check .env exists → if not, copy .env.example and warn to fill in API keys
4. Run scripts/setup-vault.ts
5. Run pnpm build (compile tsconfig project references)
6. Print: "Setup complete. Run: pnpm cli ingest <url>"
```

Both scripts are TypeScript, run via `tsx`. Added to `package.json`:
```json
{
  "scripts": {
    "setup":       "tsx scripts/setup.ts",
    "setup:vault": "tsx scripts/setup-vault.ts"
  }
}
```

### 12.5 Docker Compose stack (MVP+)

Not needed at POC — CLI + vault work without any containers. Added at MVP.

```yaml
# infra/docker/compose.yml
services:
  app:
    build: .
    env_file: .env
    volumes:
      - ${VAULT_PATH}:/vault        # mount vault as a volume so container reads same git repo
    depends_on: [redis]

  worker:
    build: .
    command: pnpm worker
    env_file: .env
    volumes:
      - ${VAULT_PATH}:/vault
    depends_on: [redis]

  redis:
    image: redis:7-alpine
    volumes:
      - redis-data:/data

volumes:
  redis-data:
```

**Vault mount rule:** All containers that need vault access mount `VAULT_PATH` as `/vault`. The `VAULT_PATH` env var inside containers is set to `/vault`. No container writes to the monorepo source tree.

### 12.6 `.env.example`

Committed to the monorepo (`.env` is gitignored). Documents all required and optional variables.

```bash
# Required
VAULT_PATH=./labwiki/vault
VAULT_AUTHOR_NAME="Compendium Agent"
VAULT_AUTHOR_EMAIL="agent@compendium.local"
OPENAI_API_KEY=

# Optional
VAULT_DEFAULT_BRANCH=main
VAULT_REMOTE=
ANTHROPIC_API_KEY=
REDIS_URL=redis://localhost:6379
DATABASE_URL=
PORT=3000
```
