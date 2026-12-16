import { describe, expect, it, vi } from "vitest"
import type { LlmPort, RetrievalPort } from "../../src/ports"
import { debateQuestion } from "../../src/use-cases/debate-question"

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

const VAULT_PATH = "/tmp/fake-vault"

const BASE_INPUT = {
  requestId: "00000000-0000-0000-0000-000000000000",
  requestedAt: "2026-04-05T00:00:00Z",
  actor: "cli" as const,
  payload: { question: "Is Foo better than Bar?" },
}

describe("debateQuestion", () => {
  it("offline fallback with hits: returns pro/con positions", async () => {
    const retrieval = makeRetrievalMock()

    const result = await debateQuestion(BASE_INPUT, {
      vaultPath: VAULT_PATH,
      retrieval,
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.positions).toHaveLength(2)
      expect(result.data.positions[0]!.stance).toBe("pro")
      expect(result.data.positions[1]!.stance).toBe("con")
      expect(result.data.synthesis).toContain("1 page(s)")
      expect(result.data.hits).toHaveLength(1)
    }
  })

  it("offline fallback with no hits: says no pages found", async () => {
    const retrieval = makeRetrievalMock([])

    const result = await debateQuestion(BASE_INPUT, {
      vaultPath: VAULT_PATH,
      retrieval,
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.synthesis).toContain("No LLM configured")
      expect(result.data.hits).toHaveLength(0)
    }
  })

  it("LLM path: parses structured JSON response", async () => {
    const retrieval = makeRetrievalMock()
    const llm: LlmPort = {
      completeText: vi.fn().mockResolvedValue(
        JSON.stringify({
          pro: { summary: "Foo has strong evidence.", evidence: ["wiki/concepts/foo.md"] },
          con: { summary: "Bar has some merits.", evidence: ["wiki/concepts/bar.md"] },
          synthesis: "Overall, Foo is better supported by vault evidence.",
        }),
      ),
    }

    const result = await debateQuestion(BASE_INPUT, {
      vaultPath: VAULT_PATH,
      retrieval,
      llm,
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.positions[0]!.summary).toBe("Foo has strong evidence.")
      expect(result.data.positions[1]!.summary).toBe("Bar has some merits.")
      expect(result.data.synthesis).toBe("Overall, Foo is better supported by vault evidence.")
    }
    expect(llm.completeText).toHaveBeenCalledOnce()
  })

  it("LLM path: accepts JSON wrapped in a code fence", async () => {
    const llm: LlmPort = {
      completeText: vi
        .fn()
        .mockResolvedValue(
          '```json\n{"pro":{"summary":"a","evidence":[]},"con":{"summary":"b","evidence":[]},"synthesis":"c"}\n```',
        ),
    }

    const result = await debateQuestion(BASE_INPUT, {
      vaultPath: VAULT_PATH,
      retrieval: makeRetrievalMock(),
      llm,
    })

    expect(result.ok).toBe(true)
  })

  it("LLM failure: returns error envelope", async () => {
    const retrieval = makeRetrievalMock()
    const llm: LlmPort = {
      completeText: vi.fn().mockRejectedValue(new Error("API down")),
    }

    const result = await debateQuestion(BASE_INPUT, {
      vaultPath: VAULT_PATH,
      retrieval,
      llm,
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.message).toContain("Debate failed")
    }
  })
})
