import type { CompendiumConfig } from "@alexander-llm/config"
import { getPromptPath, loadPromptFile, parseEnv, resolveLlmProvider } from "@alexander-llm/config"
import { escapePromptDelimiters } from "@alexander-llm/domain"
import { completeText } from "@alexander-llm/providers"

const DEFAULT_COMPILER_PROMPT = `You are a careful wiki compiler. Given raw markdown from a source, produce a single polished wiki page in Markdown.
Use a clear H1 title on the first line, then structured sections. Preserve factual claims; do not invent sources.`

const MAX_PROMPT_SOURCE_CHARS = 120_000

export interface CompileContext {
  config: CompendiumConfig
  repoRoot: string
}

export async function compileConceptPage(
  rawContent: string,
  sourceId: string,
  ctx?: CompileContext,
): Promise<{ title: string; content: string; claimIds: string[]; mode: "llm" | "passthrough" }> {
  if (ctx) {
    try {
      const env = parseEnv()
      if (resolveLlmProvider(env)) {
        const path = getPromptPath("compiler", ctx.config, ctx.repoRoot)
        const system = loadPromptFile(path, DEFAULT_COMPILER_PROMPT)
        const user = `Source id: ${sourceId}\n\n<vault-content>\n${escapePromptDelimiters(rawContent.slice(0, MAX_PROMPT_SOURCE_CHARS))}\n</vault-content>`
        const out = await completeText({
          role: "compiler",
          system,
          user,
          config: ctx.config,
        })
        const titleLine = out.match(/^#\s+(.+)$/m)
        return {
          title: titleLine?.[1]?.trim() ?? sourceId,
          content: out.trim(),
          claimIds: [],
          mode: "llm",
        }
      }
    } catch {
      /* deterministic fallback */
    }
  }

  const titleMatch = rawContent.match(/^#\s+(.+)$/m)
  const title = titleMatch?.[1]?.trim() ?? sourceId
  return { title, content: rawContent, claimIds: [], mode: "passthrough" }
}
