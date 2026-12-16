import { CONTEXT_HIT_LIMIT, CONTEXT_SNIPPET_CHARS } from "../constants"
import type { RetrievalPort } from "../ports"

/** Searches the vault and reads the matching text to judge or answer a question. */
export async function searchContext(
  ports: { vaultPath: string; retrieval: RetrievalPort },
  question: string,
) {
  const hits = await ports.retrieval.search(ports.vaultPath, question, CONTEXT_HIT_LIMIT)
  const context = await ports.retrieval.readSnippets(ports.vaultPath, hits, CONTEXT_SNIPPET_CHARS)
  return { hits, context }
}

export function toHitSummary(hit: { vaultPath: string; title: string; snippet: string }) {
  return { vaultPath: hit.vaultPath, title: hit.title, snippet: hit.snippet }
}
