import { describe, expect, it, vi } from "vitest"
import type { RetrievalPort } from "../../src/ports"
import { makeErrEnvelope, makeOkEnvelope, makeVaultMock } from "../../src/test-utils"
import { listWatchlists, runWatchlist, upsertWatchlist } from "../../src/use-cases/watchlist"

const NOW = "2026-07-28T00:00:00Z"
const REQ_ID = "00000000-0000-0000-0000-000000000000"

const SAMPLE_WATCHLISTS = [
  {
    id: "wl_test1",
    name: "ML Papers",
    queries: ["machine learning", "neural networks"],
    createdAt: NOW,
  },
]

describe("listWatchlists", () => {
  it("returns empty array when file does not exist", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeErrEnvelope({ code: "VAULT_READ_FAILED", kind: "infra", message: "not found" }),
        ),
    })

    const r = await listWatchlists(
      { requestId: REQ_ID, requestedAt: NOW, actor: "cli" as const, payload: {} },
      { vault },
    )
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.data.watchlists).toEqual([])
  })

  it("returns watchlists when file exists", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeOkEnvelope({
            content: JSON.stringify(SAMPLE_WATCHLISTS),
            vaultPath: "system/watchlists.json",
          }),
        ),
    })

    const r = await listWatchlists(
      { requestId: REQ_ID, requestedAt: NOW, actor: "cli" as const, payload: {} },
      { vault },
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.watchlists).toHaveLength(1)
      expect(r.data.watchlists[0]!.name).toBe("ML Papers")
    }
  })
})

describe("upsertWatchlist", () => {
  it("creates a new watchlist", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeErrEnvelope({ code: "VAULT_READ_FAILED", kind: "infra", message: "not found" }),
        ),
      writePage: vi
        .fn()
        .mockResolvedValue(
          makeOkEnvelope({ commitHash: "abc123", vaultPath: "system/watchlists.json" }),
        ),
    })

    const r = await upsertWatchlist(
      {
        requestId: REQ_ID,
        requestedAt: NOW,
        actor: "cli" as const,
        payload: { name: "AI News", queries: ["GPT", "Claude"] },
      },
      { vault },
    )

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.watchlist.name).toBe("AI News")
      expect(r.data.watchlist.queries).toEqual(["GPT", "Claude"])
      expect(r.data.commitHash).toBe("abc123")
    }
    expect(vault.writePage).toHaveBeenCalledOnce()
    const write = (vault.writePage as ReturnType<typeof vi.fn>).mock.calls[0]![0]
    expect(write.payload.vaultPath).toBe("system/watchlists.json")
    expect(JSON.parse(write.payload.content)).toEqual([
      expect.objectContaining({ name: "AI News", queries: ["GPT", "Claude"] }),
    ])
  })

  it("updates existing watchlist by id", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeOkEnvelope({
            content: JSON.stringify(SAMPLE_WATCHLISTS),
            vaultPath: "system/watchlists.json",
          }),
        ),
      writePage: vi
        .fn()
        .mockResolvedValue(
          makeOkEnvelope({ commitHash: "def456", vaultPath: "system/watchlists.json" }),
        ),
    })

    const r = await upsertWatchlist(
      {
        requestId: REQ_ID,
        requestedAt: NOW,
        actor: "cli" as const,
        payload: { id: "wl_test1", name: "ML Papers Updated", queries: ["deep learning"] },
      },
      { vault },
    )

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.watchlist.id).toBe("wl_test1")
      expect(r.data.watchlist.name).toBe("ML Papers Updated")
    }
  })
})

describe("runWatchlist", () => {
  it("returns not found for unknown id", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeErrEnvelope({ code: "VAULT_READ_FAILED", kind: "infra", message: "not found" }),
        ),
    })
    const retrieval: RetrievalPort = {
      search: vi.fn(),
      readSnippets: vi.fn(),
    }

    const r = await runWatchlist(
      {
        requestId: REQ_ID,
        requestedAt: NOW,
        actor: "cli" as const,
        payload: { id: "wl_nonexistent" },
      },
      { vault, vaultPath: "/tmp/vault", retrieval },
    )

    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error.message).toContain("not found")
  })

  it("searches each query and returns results", async () => {
    const vault = makeVaultMock({
      readPage: vi
        .fn()
        .mockResolvedValue(
          makeOkEnvelope({
            content: JSON.stringify(SAMPLE_WATCHLISTS),
            vaultPath: "system/watchlists.json",
          }),
        ),
    })

    const retrieval: RetrievalPort = {
      search: vi
        .fn()
        .mockResolvedValue([
          { vaultPath: "wiki/concepts/ml.md", title: "ML", snippet: "about ML", score: 0.8 },
        ]),
      readSnippets: vi.fn().mockResolvedValue(""),
    }

    const r = await runWatchlist(
      { requestId: REQ_ID, requestedAt: NOW, actor: "cli" as const, payload: { id: "wl_test1" } },
      { vault, vaultPath: "/tmp/vault", retrieval },
    )

    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.data.results).toHaveLength(2)
      expect(r.data.results[0]!.query).toBe("machine learning")
      expect(r.data.results[0]!.hitCount).toBe(1)
      expect(r.data.summary).toContain("ML Papers")
    }
    expect(retrieval.search).toHaveBeenCalledTimes(2)
  })
})
