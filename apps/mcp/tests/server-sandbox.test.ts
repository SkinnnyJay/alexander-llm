/**
 * Drives the real MCP server over stdio from a throwaway working directory.
 */

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const BIN = fileURLToPath(new URL("../bin/mcp.cjs", import.meta.url))
const ROOT_PKG = fileURLToPath(new URL("../../../package.json", import.meta.url))

let base: string
let sandbox: string
let client: Client

async function call(
  name: string,
  args: Record<string, unknown>,
): Promise<{ isError: boolean; text: string }> {
  const res = await client.callTool({ name, arguments: args })
  const content = res.content as { text?: string }[]
  return { isError: res.isError === true, text: content.map((c) => c.text ?? "").join("\n") }
}

beforeAll(async () => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "mcp-sandbox-test-")))
  sandbox = join(base, "work")
  const outside = join(base, "outside")
  for (const d of [
    sandbox,
    outside,
    join(base, "home"),
    join(sandbox, "a"),
    join(sandbox, "batch"),
    join(sandbox, "kept"),
  ]) {
    mkdirSync(d, { recursive: true })
  }
  writeFileSync(join(outside, "x.pdf"), "%PDF-1.4 outside")
  writeFileSync(join(outside, "secret.md"), "# outside secret")
  writeFileSync(join(sandbox, "batch", "ok.md"), "# inside batch")
  writeFileSync(join(sandbox, "kept", "linked.md"), "# inside sandbox via link")
  symlinkSync(join(outside, "secret.md"), join(sandbox, "batch", "file-link.md"))
  symlinkSync(outside, join(sandbox, "batch", "dir-link"))
  symlinkSync(join(sandbox, "kept", "linked.md"), join(sandbox, "batch", "inside-link.md"))
  symlinkSync(outside, join(sandbox, "out-dir"))
  symlinkSync(join(base, "not-there"), join(sandbox, "dangling"))

  client = new Client({ name: "sandbox-test", version: "1.0.0" })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [BIN],
      cwd: sandbox,
      env: {
        PATH: process.env.PATH ?? "",
        HOME: join(base, "home"),
        VAULT_PATH: join(base, "vault"),
        GIT_AUTHOR_NAME: "t",
        GIT_AUTHOR_EMAIL: "t@example.com",
        GIT_COMMITTER_NAME: "t",
        GIT_COMMITTER_EMAIL: "t@example.com",
      },
    }),
  )
}, 60_000)

afterAll(async () => {
  await client?.close()
  rmSync(base, { recursive: true, force: true })
})

describe("MCP server version", () => {
  it("reports the release version from package.json", () => {
    const { version } = JSON.parse(readFileSync(ROOT_PKG, "utf-8")) as { version: string }
    expect(client.getServerVersion()?.version).toBe(version)
  })
})

describe("MCP server path sandbox", () => {
  it.each([
    ["ingest_pdf", "a/../../outside/x.pdf"],
    ["ingest_pdf", "out-dir/x.pdf"],
    ["ingest_url", "a/../../outside/secret.md"],
    ["ingest_file", "../outside/secret.md"],
    ["ingest_file", "http://../../outside/secret.md"],
  ])("%s rejects %s", async (tool, uri) => {
    const r = await call(tool, { uri })
    expect(r.isError).toBe(true)
    expect(r.text).toContain("escapes the allowed sandbox")
  })

  it.each(["ingest_file", "ingest_pdf", "ingest_url"])(
    "%s rejects a file:// URI outside",
    async (tool) => {
      const r = await call(tool, { uri: `file://${base}/outside/secret.md` })
      expect(r.isError).toBe(true)
      expect(r.text).toContain("escapes the allowed sandbox")
    },
  )

  it("run_research rejects a new workspace behind a symlink that leaves the sandbox", async () => {
    for (const hostWorkspace of ["out-dir/new", "dangling"]) {
      const r = await call("run_research", { researchYamlPath: "r.yaml", hostWorkspace })
      expect(r.isError).toBe(true)
      expect(r.text).toContain("escapes the allowed sandbox")
    }
  })

  it("run_research rejects a docker image that would be read as a docker flag", async () => {
    const r = await call("run_research", {
      researchYamlPath: "r.yaml",
      hostWorkspace: "a",
      dockerImage: "-v=/:/host",
    })
    expect(r.isError).toBe(true)
    expect(r.text).toContain("Invalid docker image")
  })

  it("ingest_batch does not follow symlinks out of the sandbox", async () => {
    const r = await call("ingest_batch", { directory: "batch" })
    expect(r.isError).toBe(false)
    const data = JSON.parse(r.text) as {
      processed: number
      errors: { file: string; message: string }[]
    }
    // ok.md and the link that stays inside the sandbox
    expect(data.processed).toBe(2)
    expect(data.errors.map((e) => e.file.split("/").pop()).sort()).toEqual([
      "dir-link",
      "file-link.md",
    ])
  }, 60_000)
})
