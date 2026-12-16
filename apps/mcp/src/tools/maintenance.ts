import { healVault, runResearch } from "@alexander-llm/application"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { Ports } from "../di"
import { assertPathInSandbox } from "../path-sandbox"
import { errResult, guarded, mcpRequest, toResult } from "../results"

const DEFAULT_IMAGE = "node:24-bookworm"

const researchSchema = z.object({
  researchYamlPath: z.string().min(1),
  hostWorkspace: z.string().min(1),
  dockerImage: z.string().optional(),
})

type ResearchArgs = z.infer<typeof researchSchema>

async function research(p: Ports, args: ResearchArgs) {
  const { researchYamlPath, hostWorkspace, dockerImage } = args
  // The image is a positional `docker run` argument; a leading "-" would be parsed as a flag (e.g. a mount).
  if (dockerImage?.startsWith("-")) return errResult(`Invalid docker image: ${dockerImage}`)
  try {
    assertPathInSandbox(researchYamlPath)
    assertPathInSandbox(hostWorkspace)
  } catch (e) {
    return errResult(String(e))
  }
  const request = mcpRequest({
    researchYamlPath,
    hostWorkspace,
    dockerImage: dockerImage ?? DEFAULT_IMAGE,
  })
  return toResult(await runResearch(request, { vault: p.vault, llm: p.llm }))
}

export function registerResearchTool(server: McpServer, p: Ports): void {
  server.registerTool(
    "run_research",
    {
      description: "LabWiki: run research.yaml in Docker; writes run page on a branch.",
      inputSchema: researchSchema.shape,
    },
    guarded(researchSchema, (args) => research(p, args)),
  )
}

export function registerHealTool(server: McpServer, p: Ports): void {
  server.registerTool(
    "heal_vault",
    {
      description:
        "Repair vault skeleton: restore missing system files (index.md, journal.jsonl, etc.).",
      inputSchema: {},
    },
    async () => toResult(await healVault(mcpRequest({}), { vault: p.vault })),
  )
}
