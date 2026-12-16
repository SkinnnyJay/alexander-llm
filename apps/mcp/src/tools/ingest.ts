import { ingestBatch, ingestSource } from "@alexander-llm/application"
import { IngestProfileSchema, PrioritySchema } from "@alexander-llm/contracts"
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { z } from "zod"
import type { Ports } from "../di"
import { assertLocalInputInSandbox, assertPathInSandbox, assertUriSandbox } from "../path-sandbox"
import { guarded, mcpRequest, toResult } from "../results"

type Profile = z.infer<typeof IngestProfileSchema>

const uriSchema = z.object({ uri: z.string().min(1) })
const directorySchema = z.object({ directory: z.string().min(1) })

const { auto, youtube, pdf, file, article, crawl } = IngestProfileSchema.enum

interface UriTool {
  name: string
  description: string
  profile: Profile
  checkSandbox?: (uri: string) => void
}

const URI_TOOLS: UriTool[] = [
  {
    name: "ingest_url",
    description: "Ingest any URL into the vault (auto-detect PDF, YouTube, gist).",
    profile: auto,
    checkSandbox: assertUriSandbox,
  },
  {
    name: "ingest_youtube",
    description: "Ingest a YouTube URL via transcript.",
    profile: youtube,
  },
  {
    name: "ingest_pdf",
    description: "Ingest a PDF from file path or https URL.",
    profile: pdf,
    checkSandbox: assertUriSandbox,
  },
  {
    name: "ingest_file",
    description: "Ingest a local file (md, html, pdf, epub via pandoc, …).",
    profile: file,
    checkSandbox: assertLocalInputInSandbox,
  },
  {
    name: "ingest_article",
    description: "Ingest a web page URL as Markdown, without gist or PDF detection.",
    profile: article,
    checkSandbox: assertUriSandbox,
  },
  {
    name: "ingest_crawl",
    description: "Same as ingest_article.",
    profile: crawl,
    checkSandbox: assertUriSandbox,
  },
]

function isInSandbox(path: string): boolean {
  try {
    assertPathInSandbox(path)
    return true
  } catch {
    return false
  }
}

function registerUriTool(server: McpServer, p: Ports, tool: UriTool): void {
  server.registerTool(
    tool.name,
    { description: tool.description, inputSchema: uriSchema.shape },
    guarded(
      uriSchema,
      async ({ uri }) => {
        const request = mcpRequest({
          uri,
          priority: PrioritySchema.enum.normal,
          ingestProfile: tool.profile,
          cwd: process.cwd(),
        })
        return toResult(await ingestSource(request, { vault: p.vault, intake: p.intake }))
      },
      ({ uri }) => tool.checkSandbox?.(uri),
    ),
  )
}

export function registerIngestTools(server: McpServer, p: Ports): void {
  for (const tool of URI_TOOLS) registerUriTool(server, p, tool)

  server.registerTool(
    "ingest_batch",
    { description: "Batch ingest files from a directory.", inputSchema: directorySchema.shape },
    guarded(
      directorySchema,
      async ({ directory }) => {
        const response = await ingestBatch(
          mcpRequest({ directory }),
          { vault: p.vault, intake: p.intake },
          undefined,
          { isPathAllowed: isInSandbox },
        )
        return toResult(response)
      },
      ({ directory }) => assertPathInSandbox(directory),
    ),
  )
}
