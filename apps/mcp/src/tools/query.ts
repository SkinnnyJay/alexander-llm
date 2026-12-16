import {
  answerQuestion,
  debateQuestion,
  searchKnowledge,
  verifyAnswer,
} from "@alexander-llm/application"
import { resolveLlmProvider } from "@alexander-llm/config"
import { SearchKnowledgePayloadSchema } from "@alexander-llm/contracts"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { Ports } from "../di"
import { guarded, mcpRequest, toResult } from "../results"

const answerSchema = z.object({
  question: z.string().min(1),
  writeSynthesis: z.boolean().optional(),
})
const verifySchema = z.object({ question: z.string().min(1), answer: z.string().min(1) })
const debateSchema = z.object({ question: z.string().min(1) })

function registerSearch(server: McpServer, p: Ports): void {
  server.registerTool(
    "search",
    {
      description: "Search vault markdown: index → frontmatter → body (wiki then raw).",
      inputSchema: SearchKnowledgePayloadSchema.shape,
    },
    guarded(SearchKnowledgePayloadSchema, async (payload) => {
      const ports = { vaultPath: p.vaultPath, retrieval: p.retrieval }
      return toResult(await searchKnowledge(mcpRequest(payload), ports))
    }),
  )
}

function registerAnswer(server: McpServer, p: Ports): void {
  server.registerTool(
    "answer",
    {
      description: "Answer a question using vault retrieval (+ LLM when configured).",
      inputSchema: answerSchema.shape,
    },
    guarded(answerSchema, async ({ question, writeSynthesis }) => {
      const request = mcpRequest({ question, writeSynthesis: writeSynthesis ?? false })
      const response = await answerQuestion(request, {
        vaultPath: p.vaultPath,
        vault: p.vault,
        retrieval: p.retrieval,
        ...(resolveLlmProvider() ? { llm: p.llm } : {}),
      })
      return toResult(response)
    }),
  )
}

function registerVerify(server: McpServer, p: Ports): void {
  server.registerTool(
    "verify_answer",
    {
      description:
        "Verify an answer against vault context. Returns verdict (keep/revise/reject) with rationale.",
      inputSchema: verifySchema.shape,
    },
    guarded(verifySchema, async (payload) => {
      const ports = { vaultPath: p.vaultPath, retrieval: p.retrieval, llm: p.llm }
      return toResult(await verifyAnswer(mcpRequest(payload), ports))
    }),
  )
}

export function registerQueryTools(server: McpServer, p: Ports): void {
  registerSearch(server, p)
  registerAnswer(server, p)
  registerVerify(server, p)
}

export function registerDebateTool(server: McpServer, p: Ports): void {
  server.registerTool(
    "debate",
    {
      description: "Debate a question: produce pro/con positions + synthesis from vault context.",
      inputSchema: debateSchema.shape,
    },
    guarded(debateSchema, async ({ question }) => {
      const response = await debateQuestion(mcpRequest({ question }), {
        vaultPath: p.vaultPath,
        retrieval: p.retrieval,
        ...(resolveLlmProvider() ? { llm: p.llm } : {}),
      })
      return toResult(response)
    }),
  )
}
