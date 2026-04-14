import { config as loadDotenv } from "dotenv"
import { randomUUID } from "crypto"
import { z } from "zod"
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js"
import { PageKindSchema } from "@alexander-llm/domain"
import {
  ingestSource,
  ingestBatch,
  compilePage,
  answerQuestion,
  searchKnowledge,
  runResearch,
} from "@alexander-llm/application"
import { buildPorts } from "./di"
import { SearchKnowledgePayloadSchema } from "@alexander-llm/contracts"

const _vaultFromShell = process.env["VAULT_PATH"]
const _llmProviderFromShell = process.env["COMP_LLM_PROVIDER"]
loadDotenv()
loadDotenv({ path: ".env.local", override: true })
if (_vaultFromShell) process.env["VAULT_PATH"] = _vaultFromShell
if (_llmProviderFromShell) process.env["COMP_LLM_PROVIDER"] = _llmProviderFromShell

function textResult(obj: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }] }
}

function errResult(message: string) {
  return { isError: true as const, content: [{ type: "text" as const, text: message }] }
}

const uriSchema = z.object({ uri: z.string().min(1) })

async function main() {
  const server = new McpServer({ name: "compendium", version: "0.0.1" })
  const p = await buildPorts()

  server.registerResource(
    "vault_index",
    "vault://system/index.md",
    { description: "Compiled page index (system/index.md)", mimeType: "text/markdown" },
    async () => {
      const r = await p.vault.readPage({
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: "mcp",
        payload: { pageId: "index", vaultPath: "system/index.md" },
      })
      if (!r.ok) {
        return {
          contents: [{ uri: "vault://system/index.md", mimeType: "text/plain", text: r.error.message }],
        }
      }
      return {
        contents: [{ uri: "vault://system/index.md", mimeType: "text/markdown", text: r.data.content }],
      }
    },
  )

  server.registerResource(
    "vault_journal",
    "vault://system/journal.jsonl",
    { description: "Append-only journal (NDJSON)", mimeType: "application/x-ndjson" },
    async () => {
      const r = await p.vault.readPage({
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: "mcp",
        payload: { pageId: "journal", vaultPath: "system/journal.jsonl" },
      })
      if (!r.ok) {
        return {
          contents: [{ uri: "vault://system/journal.jsonl", mimeType: "text/plain", text: r.error.message }],
        }
      }
      return {
        contents: [{ uri: "vault://system/journal.jsonl", mimeType: "application/x-ndjson", text: r.data.content }],
      }
    },
  )

  server.registerTool(
    "ingest_url",
    {
      description: "Ingest any URL into the vault (auto-detect PDF, YouTube, gist).",
      inputSchema: uriSchema.shape,
    },
    async (args) => {
      const parsed = uriSchema.safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "auto",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  server.registerTool(
    "ingest_youtube",
    {
      description: "Ingest a YouTube URL via transcript.",
      inputSchema: uriSchema.shape,
    },
    async (args) => {
      const parsed = uriSchema.safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "youtube",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  server.registerTool(
    "ingest_pdf",
    {
      description: "Ingest a PDF from file path or https URL.",
      inputSchema: uriSchema.shape,
    },
    async (args) => {
      const parsed = uriSchema.safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "pdf",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  server.registerTool(
    "ingest_file",
    {
      description: "Ingest a local file (md, html, pdf, epub via pandoc, …).",
      inputSchema: uriSchema.shape,
    },
    async (args) => {
      const parsed = uriSchema.safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: "file",
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  function ingestUrlWithProfile(profile: "article" | "crawl") {
    return async (args: unknown) => {
      const parsed = uriSchema.safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await ingestSource(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            uri: parsed.data.uri,
            priority: "normal",
            ingestProfile: profile,
            cwd: process.cwd(),
          },
        },
        { vault: p.vault, intake: p.intake },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    }
  }

  server.registerTool(
    "ingest_article",
    {
      description: "Ingest article / noisy HTML URL with heavier cleanup.",
      inputSchema: uriSchema.shape,
    },
    ingestUrlWithProfile("article"),
  )

  server.registerTool(
    "ingest_crawl",
    {
      description: "Same cleanup path as ingest_article (crawl-style fetch).",
      inputSchema: uriSchema.shape,
    },
    ingestUrlWithProfile("crawl"),
  )

  server.registerTool(
    "ingest_batch",
    {
      description: "Batch ingest files from a directory.",
      inputSchema: { directory: z.string().min(1) },
    },
    async (args) => {
      const parsed = z.object({ directory: z.string().min(1) }).safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await ingestBatch(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: { directory: parsed.data.directory },
        },
        { vault: p.vault, intake: p.intake },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  server.registerTool(
    "compile",
    {
      description: "Compile a raw source id into a wiki page.",
      inputSchema: {
        sourceId: z.string().min(1),
        pageKind: z.string().optional(),
      },
    },
    async (args) => {
      const schema = z.object({
        sourceId: z.string().min(1),
        pageKind: z.string().optional(),
      })
      const parsed = schema.safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const pk = PageKindSchema.safeParse(parsed.data.pageKind ?? "concept")
      const pageKind = pk.success ? pk.data : "concept"
      const r = await compilePage(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            sourceId: parsed.data.sourceId,
            pageKind,
            branch: "main",
            force: false,
          },
        },
        { vault: p.vault, processing: p.processing },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  server.registerTool(
    "search",
    {
      description: "Search vault markdown: index → frontmatter → body (wiki then raw).",
      inputSchema: SearchKnowledgePayloadSchema.shape,
    },
    async (args) => {
      const parsed = SearchKnowledgePayloadSchema.safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await searchKnowledge(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: parsed.data,
        },
        { vaultPath: p.vaultPath },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  server.registerTool(
    "answer",
    {
      description: "Answer a question using vault retrieval (+ LLM when configured).",
      inputSchema: {
        question: z.string().min(1),
        writeSynthesis: z.boolean().optional(),
      },
    },
    async (args) => {
      const parsed = z
        .object({
          question: z.string().min(1),
          writeSynthesis: z.boolean().optional(),
        })
        .safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await answerQuestion(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            question: parsed.data.question,
            writeSynthesis: parsed.data.writeSynthesis ?? false,
          },
        },
        { vaultPath: p.vaultPath, vault: p.vault, config: p.config, repoRoot: p.repoRoot },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  server.registerTool(
    "run_research",
    {
      description: "LabWiki: run research.yaml in Docker; writes run page on a branch.",
      inputSchema: {
        researchYamlPath: z.string().min(1),
        hostWorkspace: z.string().min(1),
        dockerImage: z.string().optional(),
      },
    },
    async (args) => {
      const parsed = z
        .object({
          researchYamlPath: z.string().min(1),
          hostWorkspace: z.string().min(1),
          dockerImage: z.string().optional(),
        })
        .safeParse(args)
      if (!parsed.success) return errResult(parsed.error.message)
      const r = await runResearch(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "mcp",
          payload: {
            researchYamlPath: parsed.data.researchYamlPath,
            hostWorkspace: parsed.data.hostWorkspace,
            dockerImage: parsed.data.dockerImage ?? "node:22-bookworm",
          },
        },
        { vault: p.vault, config: p.config, repoRoot: p.repoRoot },
      )
      if (!r.ok) return errResult(r.error.message)
      return textResult(r.data)
    },
  )

  const transport = new StdioServerTransport()
  await server.connect(transport)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
