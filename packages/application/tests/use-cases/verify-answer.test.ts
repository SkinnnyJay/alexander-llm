import type { CompendiumConfig } from "@alexander-llm/config"
import { describe, expect, it, vi } from "vitest"
import type { LlmPort, RetrievalPort } from "../../src/ports"
import {
  computeOverlap,
  deterministicVerdict,
  extractTerms,
  verifyAnswer,
} from "../../src/use-cases/verify-answer"

const CONFIG: CompendiumConfig = {}
const REPO_ROOT = "/tmp/fake-repo"
const VAULT_PATH = "/tmp/fake-vault"

function makeInput(question: string, answer: string) {
  return {
    requestId: "00000000-0000-0000-0000-000000000000",
    requestedAt: "2026-07-28T00:00:00Z",
    actor: "cli" as const,
    payload: { question, answer },
  }
}

function makeRetrievalMock(
  hits: Array<{ vaultPath: string; title: string; snippet: string; score: number }>,
  snippetText: string,
): RetrievalPort {
  return {
    search: vi.fn().mockResolvedValue(hits),
    readSnippets: vi.fn().mockResolvedValue(snippetText),
  }
}

describe("extractTerms", () => {
  it("extracts lowercase tokens >= 4 chars", () => {
    const terms = extractTerms("The quick brown fox jumps over lazy dogs")
    expect(terms.has("quick")).toBe(true)
    expect(terms.has("brown")).toBe(true)
    expect(terms.has("jumps")).toBe(true)
    expect(terms.has("lazy")).toBe(true)
    expect(terms.has("dogs")).toBe(true)
    expect(terms.has("the")).toBe(false)
    expect(terms.has("fox")).toBe(false)
  })

  it("filters stop words", () => {
    const terms = extractTerms("this would have been about which their there")
    expect(terms.size).toBe(0)
  })

  it("handles empty string", () => {
    expect(extractTerms("").size).toBe(0)
  })
})

describe("computeOverlap", () => {
  it("returns 1 when all answer terms appear in context", () => {
    const answer = new Set(["neural", "network", "training"])
    const context = new Set(["neural", "network", "training", "data", "model"])
    expect(computeOverlap(answer, context)).toBe(1)
  })

  it("returns 0 when no overlap", () => {
    const answer = new Set(["quantum", "entanglement"])
    const context = new Set(["neural", "network"])
    expect(computeOverlap(answer, context)).toBe(0)
  })

  it("returns fraction for partial overlap", () => {
    const answer = new Set(["alpha", "beta", "gamma", "delta"])
    const context = new Set(["alpha", "beta"])
    expect(computeOverlap(answer, context)).toBe(0.5)
  })

  it("returns 0 for empty answer terms", () => {
    expect(computeOverlap(new Set(), new Set(["something"]))).toBe(0)
  })
})

describe("deterministicVerdict", () => {
  it("rejects when no hits", () => {
    const { verdict } = deterministicVerdict(0, 0)
    expect(verdict).toBe("reject")
  })

  it("keeps when overlap >= 0.4", () => {
    const { verdict } = deterministicVerdict(5, 0.6)
    expect(verdict).toBe("keep")
  })

  it("revises when overlap between 0.15 and 0.4", () => {
    const { verdict } = deterministicVerdict(3, 0.25)
    expect(verdict).toBe("revise")
  })

  it("rejects when overlap < 0.15", () => {
    const { verdict } = deterministicVerdict(2, 0.1)
    expect(verdict).toBe("reject")
  })

  it("boundary: exactly 0.4 is keep", () => {
    const { verdict } = deterministicVerdict(4, 0.4)
    expect(verdict).toBe("keep")
  })

  it("boundary: exactly 0.15 is revise", () => {
    const { verdict } = deterministicVerdict(2, 0.15)
    expect(verdict).toBe("revise")
  })
})

describe("verifyAnswer (deterministic, no LLM keys)", () => {
  it("returns keep when answer terms well-covered by vault context", async () => {
    const retrieval = makeRetrievalMock(
      [
        {
          vaultPath: "wiki/concepts/ml.md",
          title: "ML",
          snippet: "neural networks train on data",
          score: 0.9,
        },
      ],
      "Neural networks train on data using gradient descent optimization algorithms",
    )

    const result = await verifyAnswer(
      makeInput(
        "How do neural networks learn?",
        "Neural networks train using gradient descent optimization",
      ),
      { vaultPath: VAULT_PATH, config: CONFIG, repoRoot: REPO_ROOT, retrieval },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.verdict).toBe("keep")
      expect(result.data.hitCount).toBe(1)
      expect(result.data.overlapScore).toBeGreaterThan(0.3)
    }
  })

  it("returns reject when retrieval returns no hits", async () => {
    const retrieval = makeRetrievalMock([], "")

    const result = await verifyAnswer(
      makeInput("What is quantum entanglement?", "Quantum particles share correlated states"),
      { vaultPath: VAULT_PATH, config: CONFIG, repoRoot: REPO_ROOT, retrieval },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.verdict).toBe("reject")
      expect(result.data.hitCount).toBe(0)
    }
  })

  it("returns revise when partial overlap", async () => {
    const retrieval = makeRetrievalMock(
      [{ vaultPath: "wiki/concepts/rust.md", title: "Rust", snippet: "memory safety", score: 0.7 }],
      "Rust provides memory safety without garbage collection",
    )

    const result = await verifyAnswer(
      makeInput(
        "What is Rust?",
        "Rust is a systems programming language focused on memory safety, concurrency, and zero-cost abstractions with excellent tooling and package management",
      ),
      { vaultPath: VAULT_PATH, config: CONFIG, repoRoot: REPO_ROOT, retrieval },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(["revise", "reject"]).toContain(result.data.verdict)
    }
  })

  it("LLM path: uses llm.completeText and parses JSON verdict", async () => {
    const retrieval = makeRetrievalMock(
      [{ vaultPath: "wiki/concepts/foo.md", title: "Foo", snippet: "foo details", score: 0.9 }],
      "Foo is a well-known concept in computer science",
    )
    const llm: LlmPort = {
      completeText: vi
        .fn()
        .mockResolvedValue('{"verdict":"keep","rationale":"Well supported by vault context."}'),
    }

    const result = await verifyAnswer(
      makeInput("What is Foo?", "Foo is a concept in computer science."),
      { vaultPath: VAULT_PATH, config: CONFIG, repoRoot: REPO_ROOT, retrieval, llm },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.verdict).toBe("keep")
      expect(result.data.rationale).toBe("Well supported by vault context.")
    }
    expect(llm.completeText).toHaveBeenCalledOnce()
  })

  it("falls back to deterministic when LLM throws", async () => {
    const retrieval = makeRetrievalMock(
      [{ vaultPath: "wiki/concepts/bar.md", title: "Bar", snippet: "bar bar bar", score: 0.8 }],
      "bar bar bar bar bar context",
    )
    const llm: LlmPort = {
      completeText: vi.fn().mockRejectedValue(new Error("API key invalid")),
    }

    const result = await verifyAnswer(
      makeInput(
        "What is Bar?",
        "Bar is something entirely unrelated to anything in the vault xyz abc",
      ),
      { vaultPath: VAULT_PATH, config: CONFIG, repoRoot: REPO_ROOT, retrieval, llm },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.rationale).toContain("deterministic fallback")
    }
  })
})
