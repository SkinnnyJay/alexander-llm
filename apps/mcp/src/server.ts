import { readFileSync } from "node:fs"
import { createLogger } from "@alexander-llm/logging"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { buildPorts } from "./di"
import { loadEnvironment } from "./env"
import { registerResources } from "./resources"
import { registerCompileTool } from "./tools/compile"
import { registerIngestTools } from "./tools/ingest"
import { registerHealTool, registerResearchTool } from "./tools/maintenance"
import { registerDebateTool, registerQueryTools } from "./tools/query"

loadEnvironment()

const logger = createLogger("mcp")
const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf-8"),
) as {
  version: string
}

async function main() {
  const server = new McpServer({ name: "compendium", version })
  const p = await buildPorts()

  registerResources(server, p)
  registerIngestTools(server, p)
  registerCompileTool(server, p)
  registerQueryTools(server, p)
  registerResearchTool(server, p)
  registerDebateTool(server, p)
  registerHealTool(server, p)

  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch((e) => {
  logger.fatal({ err: e }, "mcp startup fatal")
  process.exit(1)
})
