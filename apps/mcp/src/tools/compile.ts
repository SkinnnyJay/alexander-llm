import { compilePage } from "@alexander-llm/application"
import { DEFAULT_BRANCH } from "@alexander-llm/contracts"
import { PageKindSchema } from "@alexander-llm/domain"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { Ports } from "../di"
import { guarded, mcpRequest, toResult } from "../results"

const compileSchema = z.object({
  sourceId: z.string().min(1),
  pageKind: z.string().optional(),
})

export function registerCompileTool(server: McpServer, p: Ports): void {
  server.registerTool(
    "compile",
    { description: "Compile a raw source id into a wiki page.", inputSchema: compileSchema.shape },
    guarded(compileSchema, async ({ sourceId, pageKind: requested }) => {
      const parsed = PageKindSchema.safeParse(requested ?? PageKindSchema.enum.concept)
      const pageKind = parsed.success ? parsed.data : PageKindSchema.enum.concept
      const request = mcpRequest({ sourceId, pageKind, branch: DEFAULT_BRANCH })
      return toResult(await compilePage(request, { vault: p.vault, processing: p.processing }))
    }),
  )
}
