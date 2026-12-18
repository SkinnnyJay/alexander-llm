import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ResearchConfigSchema } from "@alexander-llm/contracts"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { RunnerPort } from "../../src/ports"
import { makeOkEnvelope, makeVaultMock } from "../../src/test-utils"
import { dockerCommand, dockerFailure } from "../../src/use-cases/research/docker"
import { runResearch } from "../../src/use-cases/run-research"

const LIMITS = { network: false, memory: "1g", pidsLimit: 256 }
const WORKSPACE = { host: "/ws", image: "node:24", writable: false, limits: LIMITS }

describe("dockerFailure", () => {
  const failed = Object.assign(new Error("exit 1"), {
    stderr: Buffer.from("getaddrinfo ENOTFOUND"),
  })

  it("tells the user how to opt in to network when it was off and the failure looks like network", () => {
    const message = dockerFailure(failed, LIMITS).message
    expect(message).toContain("`network: true` in research.yaml")
    expect(message).toContain("docs/labwiki.md")
  })

  it("does not mention network when it was allowed", () => {
    expect(dockerFailure(failed, { ...LIMITS, network: true }).message).not.toContain(
      "network: true",
    )
  })

  it("does not mention network for a failure unrelated to it", () => {
    const syntax = Object.assign(new Error("exit 2"), { stderr: Buffer.from("SyntaxError: x") })
    expect(dockerFailure(syntax, LIMITS).message).not.toContain("network: true")
  })

  it("leaves the docker argv and host paths out of the message", () => {
    const execFailure = Object.assign(
      new Error("Command failed: docker run --rm -v /Users/me/secret-project:/work:ro node:24 x"),
      { code: 125, stderr: Buffer.from("boom") },
    )
    const message = dockerFailure(execFailure, LIMITS).message
    expect(message).not.toContain("/Users/me")
    expect(message).not.toContain("docker run")
    expect(message).toContain("boom")
    expect(JSON.stringify(dockerFailure(execFailure, LIMITS))).not.toContain("/Users/me")
  })
})

describe("dockerCommand", () => {
  it("defaults to no network, capped memory and processes, no capabilities", () => {
    expect(dockerCommand(WORKSPACE, ["node", "run.mjs"])).toEqual([
      "docker",
      "run",
      "--rm",
      "--network",
      "none",
      "--memory",
      "1g",
      "--pids-limit",
      "256",
      "--cap-drop",
      "ALL",
      "--security-opt",
      "no-new-privileges",
      "-v",
      "/ws:/work:ro",
      "-w",
      "/work",
      "node:24",
      "node",
      "run.mjs",
    ])
  })

  it("leaves the network on only when the config opts in", () => {
    const argv = dockerCommand({ ...WORKSPACE, limits: { ...LIMITS, network: true } }, ["x"])
    expect(argv).not.toContain("--network")
    expect(argv).toContain("--cap-drop")
  })

  it("applies larger limits and a writable mount", () => {
    const limits = { network: false, memory: "4g", pidsLimit: 1024 }
    const argv = dockerCommand({ ...WORKSPACE, writable: true, limits }, ["x"])
    expect(argv.slice(argv.indexOf("--memory"), argv.indexOf("--memory") + 4)).toEqual([
      "--memory",
      "4g",
      "--pids-limit",
      "1024",
    ])
    expect(argv).toContain("/ws:/work")
  })
})

describe("research.yaml container settings", () => {
  const base = { runCommand: ["x"], metricRegex: "m", better: "lower" as const }

  it("defaults to the locked-down profile", () => {
    expect(ResearchConfigSchema.parse(base)).toMatchObject(LIMITS)
  })

  it("accepts opt-ins and rejects a memory value docker would misread", () => {
    expect(ResearchConfigSchema.parse({ ...base, network: true, memory: "2G" }).network).toBe(true)
    expect(ResearchConfigSchema.safeParse({ ...base, memory: "--privileged" }).success).toBe(false)
    expect(ResearchConfigSchema.safeParse({ ...base, pidsLimit: 0 }).success).toBe(false)
  })
})

describe("runResearch container flags", () => {
  let dir: string

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "research-docker-"))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  async function run(yaml: string): Promise<string[]> {
    const yamlPath = join(dir, "research.yaml")
    writeFileSync(yamlPath, yaml)
    const runner: RunnerPort = { exec: vi.fn().mockResolvedValue({ stdout: "s=1", stderr: "" }) }
    const ok = makeOkEnvelope({ commitHash: "c", vaultPath: "p", ref: "r", entriesWritten: 1 })
    const vault = makeVaultMock({
      branch: vi.fn().mockResolvedValue(ok),
      writePage: vi.fn().mockResolvedValue(ok),
      appendJournal: vi.fn().mockResolvedValue(ok),
      merge: vi.fn().mockResolvedValue(ok),
    })
    await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000099",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { researchYamlPath: yamlPath, hostWorkspace: dir, dockerImage: "node:24" },
      },
      { vault, runner },
    )
    return vi.mocked(runner.exec).mock.calls[0]?.[0] ?? []
  }

  it("runs the experiment without network by default", async () => {
    const argv = await run("runCommand: [x]\nmetricRegex: 's=(\\d)'\nbetter: lower\n")
    expect(argv).toContain("--network")
    expect(argv[argv.indexOf("--network") + 1]).toBe("none")
    expect(argv).toContain("no-new-privileges")
  })

  it("honors the opt-ins from research.yaml", async () => {
    const argv = await run(
      "runCommand: [x]\nmetricRegex: 's=(\\d)'\nbetter: lower\nnetwork: true\nmemory: 2g\n",
    )
    expect(argv).not.toContain("--network")
    expect(argv[argv.indexOf("--memory") + 1]).toBe("2g")
  })
})
