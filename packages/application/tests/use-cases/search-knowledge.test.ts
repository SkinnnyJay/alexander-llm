import { describe, expect, it, vi } from "vitest"
import type { RetrievalPort } from "../../src/ports"
import { searchKnowledge } from "../../src/use-cases/search-knowledge"

const HIT = {
  vaultPath: "wiki/concepts/foo.md",
  title: "Foo",
  snippet: "relevant snippet",
  score: 0.9,
}

function makeRetrievalMock(
  hits: Array<{ vaultPath: string; title: string; snippet: string; score: number }> = [HIT],
): RetrievalPort {
  return {
    search: vi.fn().mockResolvedValue(hits),
    readSnippets: vi.fn().mockResolvedValue("Foo: relevant snippet"),
  }
}

const BASE_INPUT = {
  requestId: "00000000-0000-0000-0000-000000000000",
  requestedAt: "2026-04-05T00:00:00Z",
  actor: "cli" as const,
}

describe("searchKnowledge", () => {
  it("returns hits from retrieval port with score stripped", async () => {
    const retrieval = makeRetrievalMock()

    const result = await searchKnowledge(
      { ...BASE_INPUT, payload: { query: "foo concept", limit: 5 } },
      { vaultPath: "/tmp/vault", retrieval },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.hits).toHaveLength(1)
      expect(result.data.hits[0]?.vaultPath).toBe("wiki/concepts/foo.md")
      expect(result.data.hits[0]?.title).toBe("Foo")
      expect(result.data.hits[0]?.snippet).toBe("relevant snippet")
      expect(result.data.hits[0]).not.toHaveProperty("score")
    }
    expect(retrieval.search).toHaveBeenCalledWith("/tmp/vault", "foo concept", 5)
  })

  it("returns empty hits when retrieval finds nothing", async () => {
    const retrieval = makeRetrievalMock([])

    const result = await searchKnowledge(
      { ...BASE_INPUT, payload: { query: "unknown term" } },
      { vaultPath: "/tmp/vault", retrieval },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.hits).toHaveLength(0)
    }
  })

  it("uses default limit of 12 when not specified", async () => {
    const retrieval = makeRetrievalMock()

    await searchKnowledge(
      { ...BASE_INPUT, payload: { query: "something" } },
      { vaultPath: "/tmp/vault", retrieval },
    )

    expect(retrieval.search).toHaveBeenCalledWith("/tmp/vault", "something", 12)
  })
})
