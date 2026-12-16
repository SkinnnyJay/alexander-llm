import { randomUUID } from "node:crypto"
import {
  type Actor,
  ActorSchema,
  DEFAULT_BRANCH,
  ServiceInputSchema,
  ServiceOutputSchema,
  VaultPageKindSchema,
  type Watchlist,
  WatchlistSchema,
} from "@alexander-llm/contracts"
import { createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { z } from "zod"
import { assertActor } from "../policy"
import type { RetrievalPort, VaultPort } from "../ports"
import { errorResponse, okResponse } from "../respond"
import { toHitSummary } from "./search-context"

const WATCHLISTS_PATH = "system/watchlists.json"
const WATCHLISTS_PAGE_ID = "watchlists"
const WATCHLIST_HIT_LIMIT = 5
const WATCHLIST_ID_CHARS = 12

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
    actor: ActorSchema.enum.cli,
    payload: { pageId: WATCHLISTS_PAGE_ID, vaultPath: WATCHLISTS_PATH },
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
  return okResponse(input, start, { watchlists })
}

function upsertEntry(
  watchlists: Watchlist[],
  change: { id: string; now: string; name: string; queries: string[] },
): Watchlist {
  const index = watchlists.findIndex((w) => w.id === change.id)
  const previous = watchlists[index]
  const entry: Watchlist = {
    id: change.id,
    name: change.name,
    queries: change.queries,
    createdAt: previous?.createdAt ?? change.now,
  }
  if (previous) watchlists[index] = entry
  else watchlists.push(entry)
  return entry
}

function writeWatchlists(
  vault: VaultPort,
  actor: Actor,
  watchlists: Watchlist[],
  entry: Watchlist,
  now: string,
) {
  return vault.writePage({
    requestId: randomUUID(),
    requestedAt: now,
    actor,
    payload: {
      pageId: WATCHLISTS_PAGE_ID,
      pageKind: VaultPageKindSchema.enum.notebook,
      vaultPath: WATCHLISTS_PATH,
      content: JSON.stringify(watchlists, null, 2),
      message: `system.watchlist(${entry.id}): upsert "${entry.name}"`,
      branch: DEFAULT_BRANCH,
    },
  })
}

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
  const id = input.payload.id ?? `wl_${randomUUID().slice(0, WATCHLIST_ID_CHARS)}`
  const now = new Date().toISOString()
  const entry = upsertEntry(existing, {
    id,
    now,
    name: input.payload.name,
    queries: input.payload.queries,
  })
  const wr = await writeWatchlists(ports.vault, input.actor, existing, entry, now)

  if (!wr.ok) {
    return errorResponse(
      input,
      start,
      createError(
        ErrorCodes.VAULT_WRITE_FAILED,
        ErrorKinds.infra,
        `Failed to write watchlists: ${wr.error.message}`,
      ),
    )
  }

  return okResponse(input, start, { watchlist: entry, commitHash: wr.data.commitHash })
}

async function runQueries(
  ports: { vaultPath: string; retrieval: RetrievalPort },
  queries: string[],
) {
  const results: Array<{
    query: string
    hitCount: number
    topHits: Array<{ vaultPath: string; title: string; snippet: string }>
  }> = []

  let totalHits = 0
  for (const query of queries) {
    const hits = await ports.retrieval.search(ports.vaultPath, query, WATCHLIST_HIT_LIMIT)
    totalHits += hits.length
    results.push({ query, hitCount: hits.length, topHits: hits.map(toHitSummary) })
  }
  return { results, totalHits }
}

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
  ports: { vault: VaultPort; vaultPath: string; retrieval: RetrievalPort },
): Promise<RunWatchlistOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const all = await readWatchlistsFile(ports.vault)
  const wl = all.find((w) => w.id === input.payload.id)
  if (!wl) {
    return errorResponse(
      input,
      start,
      createError(
        ErrorCodes.INVALID_INPUT,
        ErrorKinds.domain,
        `Watchlist not found: ${input.payload.id}`,
      ),
    )
  }

  const { results, totalHits } = await runQueries(ports, wl.queries)

  const summary = `Watchlist "${wl.name}": ${wl.queries.length} queries, ${totalHits} total hits.`

  return okResponse(input, start, { watchlistId: wl.id, results, summary })
}
