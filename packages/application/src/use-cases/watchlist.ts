import { z } from "zod"
import { randomUUID } from "crypto"
import { ServiceInputSchema, ServiceOutputSchema, WatchlistSchema } from "@alexander-llm/contracts"
import type { Watchlist } from "@alexander-llm/contracts"
import { assertActor } from "../policy"
import { createError } from "@alexander-llm/errors"
import type { VaultPort, RetrievalPort } from "../ports"

const WATCHLISTS_PATH = "system/watchlists.json"

// ---------------------------------------------------------------------------
// listWatchlists
// ---------------------------------------------------------------------------

export const ListWatchlistsInputSchema = ServiceInputSchema(z.object({}))
export const ListWatchlistsOutputSchema = ServiceOutputSchema(
  z.object({ watchlists: z.array(WatchlistSchema) }),
)

export type ListWatchlistsInput = z.infer<typeof ListWatchlistsInputSchema>
export type ListWatchlistsOutput = z.infer<typeof ListWatchlistsOutputSchema>

async function readWatchlistsFile(vault: VaultPort): Promise<Watchlist[]> {
  const res = await vault.readPage({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor: "cli",
    payload: { pageId: "watchlists", vaultPath: WATCHLISTS_PATH },
  })
  if (!res.ok) return []
  try {
    const parsed = JSON.parse(res.data.content)
    return z.array(WatchlistSchema).parse(parsed)
  } catch {
    return []
  }
}

export async function listWatchlists(
  input: ListWatchlistsInput,
  ports: { vault: VaultPort },
): Promise<ListWatchlistsOutput> {
  const start = Date.now()
  assertActor(input.actor)
  const watchlists = await readWatchlistsFile(ports.vault)
  return {
    ok: true,
    data: { watchlists },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}

// ---------------------------------------------------------------------------
// upsertWatchlist
// ---------------------------------------------------------------------------

const UpsertPayloadSchema = z.object({
  name: z.string().min(1),
  queries: z.array(z.string().min(1)).min(1),
  id: z.string().optional(),
})

export const UpsertWatchlistInputSchema = ServiceInputSchema(UpsertPayloadSchema)
export const UpsertWatchlistOutputSchema = ServiceOutputSchema(
  z.object({ watchlist: WatchlistSchema, commitHash: z.string() }),
)

export type UpsertWatchlistInput = z.infer<typeof UpsertWatchlistInputSchema>
export type UpsertWatchlistOutput = z.infer<typeof UpsertWatchlistOutputSchema>

export async function upsertWatchlist(
  input: UpsertWatchlistInput,
  ports: { vault: VaultPort },
): Promise<UpsertWatchlistOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const existing = await readWatchlistsFile(ports.vault)
  const id = input.payload.id ?? `wl_${randomUUID().slice(0, 12)}`
  const now = new Date().toISOString()

  const idx = existing.findIndex((w) => w.id === id)
  const entry: Watchlist = {
    id,
    name: input.payload.name,
    queries: input.payload.queries,
    createdAt: idx >= 0 ? existing[idx]!.createdAt : now,
  }

  if (idx >= 0) {
    existing[idx] = entry
  } else {
    existing.push(entry)
  }

  const wr = await ports.vault.writeRaw({
    requestId: randomUUID(),
    requestedAt: now,
    actor: input.actor,
    payload: {
      content: JSON.stringify(existing, null, 2),
      contentHash: id,
      sourceId: "watchlists",
      uri: "system://watchlists",
      message: `system.watchlist(${id}): upsert "${entry.name}"`,
      branch: "main",
    },
  })

  if (!wr.ok) {
    return {
      ok: false,
      error: createError("VAULT_WRITE_FAILED", "infra", `Failed to write watchlists: ${wr.error.message}`),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  return {
    ok: true,
    data: { watchlist: entry, commitHash: wr.data.commitHash },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}

// ---------------------------------------------------------------------------
// runWatchlist
// ---------------------------------------------------------------------------

const RunWatchlistPayloadSchema = z.object({
  id: z.string().min(1),
})

export const RunWatchlistInputSchema = ServiceInputSchema(RunWatchlistPayloadSchema)
export const RunWatchlistOutputSchema = ServiceOutputSchema(
  z.object({
    watchlistId: z.string(),
    results: z.array(
      z.object({
        query: z.string(),
        hitCount: z.number(),
        topHits: z.array(
          z.object({ vaultPath: z.string(), title: z.string(), snippet: z.string() }),
        ),
      }),
    ),
    summary: z.string(),
  }),
)

export type RunWatchlistInput = z.infer<typeof RunWatchlistInputSchema>
export type RunWatchlistOutput = z.infer<typeof RunWatchlistOutputSchema>

export async function runWatchlist(
  input: RunWatchlistInput,
  ports: { vault: VaultPort; vaultPath: string; retrieval?: RetrievalPort },
): Promise<RunWatchlistOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const all = await readWatchlistsFile(ports.vault)
  const wl = all.find((w) => w.id === input.payload.id)
  if (!wl) {
    return {
      ok: false,
      error: createError("INVALID_INPUT", "domain", `Watchlist not found: ${input.payload.id}`),
      requestId: input.requestId,
      respondedAt: new Date().toISOString(),
      durationMs: Date.now() - start,
    }
  }

  let searchFn: (q: string) => Promise<Array<{ vaultPath: string; title: string; snippet: string; score: number }>>
  if (ports.retrieval) {
    searchFn = (q) => ports.retrieval!.search(ports.vaultPath, q, 5)
  } else {
    const { searchVault } = await import("@alexander-llm/retrieval")
    searchFn = (q) => searchVault(ports.vaultPath, q, 5)
  }

  const results: Array<{
    query: string
    hitCount: number
    topHits: Array<{ vaultPath: string; title: string; snippet: string }>
  }> = []

  let totalHits = 0
  for (const query of wl.queries) {
    const hits = await searchFn(query)
    totalHits += hits.length
    results.push({
      query,
      hitCount: hits.length,
      topHits: hits.map((h) => ({ vaultPath: h.vaultPath, title: h.title, snippet: h.snippet })),
    })
  }

  const summary = `Watchlist "${wl.name}": ${wl.queries.length} queries, ${totalHits} total hits.`

  return {
    ok: true,
    data: { watchlistId: wl.id, results, summary },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
