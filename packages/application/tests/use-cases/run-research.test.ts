import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import type { CompendiumConfig } from "@alexander-llm/config"
import { ResearchConfigSchema } from "@alexander-llm/contracts"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { parse as parseYaml } from "yaml"
import type { RunnerPort } from "../../src/ports"
import { makeOkEnvelope, makeVaultMock } from "../../src/test-utils"
import { runResearch } from "../../src/use-cases/run-research"

const CONFIG: CompendiumConfig = {}
const REPO_ROOT = "/tmp/fake-repo"

const BRANCH_OK = makeOkEnvelope({ ref: "research/run-test" })
const WRITE_OK = makeOkEnvelope({ commitHash: "abc123", vaultPath: "wiki/runs/run_test.md" })
const JOURNAL_OK = makeOkEnvelope({ commitHash: "abc123", entriesWritten: 1 })
const MERGE_OK = makeOkEnvelope({ commitHash: "merged123" })

function makeRunnerMock(stdout = ""): RunnerPort {
  return { exec: vi.fn().mockResolvedValue({ stdout, stderr: "" }) }
}

function makeVaultForRun() {
  return makeVaultMock({
    branch: vi.fn().mockResolvedValue(BRANCH_OK),
    writePage: vi.fn().mockResolvedValue(WRITE_OK),
    appendJournal: vi.fn().mockResolvedValue(JOURNAL_OK),
    merge: vi.fn().mockResolvedValue(MERGE_OK),
  })
}

const YAML_LOWER = `runCommand: [echo, hello]
metricRegex: 'score=(\\d+\\.?\\d*)'
better: lower
baselineMetric: 10`

const YAML_HIGHER = `runCommand: [echo, hello]
metricRegex: 'score=(\\d+\\.?\\d*)'
better: higher
baselineMetric: 5`

const YAML_WITH_PATCH = `runCommand: [echo, hello]
metricRegex: 'score=(\\d+\\.?\\d*)'
better: lower
baselineMetric: 10
patchCommand: [node, apply-patch.js]`

describe("runResearch", () => {
  let tmpDir: string
  let yamlPath: string

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), "run-research-test-"))
    yamlPath = join(tmpDir, "research.yaml")
  })

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true })
  })

  it("deterministic keep: metric meets baseline (lower is better)", async () => {
    writeFileSync(yamlPath, YAML_LOWER)
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("score=5.0\nother output")

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000000",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.metric).toBe(5)
      expect(result.data.judgeDecision).toBe("keep")
      expect(result.data.judgeRationale).toContain("Deterministic")
      expect(result.data.branch).toMatch(/^research\/run-/)
    }
    expect(vault.branch).toHaveBeenCalledOnce()
    expect(vault.writePage).toHaveBeenCalledOnce()
    const writtenPage = (vault.writePage as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(writtenPage.payload.content).toContain('status: "verified"')
    expect(writtenPage.payload.content).toContain(`vaultPath: "${writtenPage.payload.vaultPath}"`)
    expect(vault.merge).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          from: expect.stringMatching(/^research\/run-/),
          into: "main",
        }),
      }),
    )
  })

  it("deterministic discard: metric exceeds baseline (lower is better)", async () => {
    writeFileSync(yamlPath, YAML_LOWER.replace("baselineMetric: 10", "baselineMetric: 3"))
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("score=7.5")

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000001",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.metric).toBe(7.5)
      expect(result.data.judgeDecision).toBe("discard")
    }
    const writtenPage = (vault.writePage as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(writtenPage.payload.content).toContain('status: "stale"')
    expect(writtenPage.payload.content).toContain(`vaultPath: "${writtenPage.payload.vaultPath}"`)
  })

  it("deterministic keep: metric meets baseline (higher is better)", async () => {
    writeFileSync(yamlPath, YAML_HIGHER)
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("score=8.0")

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000002",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.metric).toBe(8)
      expect(result.data.judgeDecision).toBe("keep")
    }
  })

  it("default keep when no metric matches regex", async () => {
    writeFileSync(yamlPath, YAML_LOWER)
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("no metric here")

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000003",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.metric).toBeNull()
      expect(result.data.judgeDecision).toBe("keep")
      expect(result.data.judgeRationale).toContain("No metric")
    }
    const writtenPage = (vault.writePage as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]
    expect(writtenPage.payload.content).toContain('status: "draft"')
    expect(vault.merge).not.toHaveBeenCalled()
  })

  it("returns error for invalid YAML", async () => {
    writeFileSync(yamlPath, ": broken yaml [")
    const vault = makeVaultMock()

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000004",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT },
    )

    expect(result.ok).toBe(false)
  })

  it("returns error for YAML missing required fields", async () => {
    writeFileSync(yamlPath, "runCommand: [echo]\n")
    const vault = makeVaultMock()

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000005",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT },
    )

    expect(result.ok).toBe(false)
  })

  it("runs patchCommand after keep decision", async () => {
    writeFileSync(yamlPath, YAML_WITH_PATCH)
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("score=5.0")

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000006",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.judgeDecision).toBe("keep")
    }
    expect(runner.exec).toHaveBeenCalledTimes(2)
    const patchCall = (runner.exec as ReturnType<typeof vi.fn>).mock.calls[1]
    expect(patchCall?.[0]).toContain("apply-patch.js")
  })

  it("skips patchCommand when no metric was extracted", async () => {
    writeFileSync(yamlPath, YAML_WITH_PATCH)
    const runner = makeRunnerMock("no score here")

    await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000016",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault: makeVaultForRun(), config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(runner.exec).toHaveBeenCalledTimes(1)
  })

  it("rejects a docker image that docker would parse as a flag", async () => {
    writeFileSync(yamlPath, YAML_WITH_PATCH)
    const runner = makeRunnerMock("score=5.0")

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000017",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: { researchYamlPath: yamlPath, hostWorkspace: tmpDir, dockerImage: "--privileged" },
      },
      { vault: makeVaultForRun(), config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(result.ok).toBe(false)
    expect(runner.exec).not.toHaveBeenCalled()
  })

  it.each(["/tmp/a:/etc", "/tmp/a,b", "/tmp/a\nb"])(
    "rejects a host workspace that would alter the -v mount: %j",
    async (hostWorkspace) => {
      writeFileSync(yamlPath, YAML_WITH_PATCH)
      const runner = makeRunnerMock("score=5.0")

      const result = await runResearch(
        {
          requestId: "00000000-0000-0000-0000-000000000018",
          requestedAt: "2026-04-05T00:00:00Z",
          actor: "cli",
          payload: { researchYamlPath: yamlPath, hostWorkspace, dockerImage: "node:24" },
        },
        { vault: makeVaultForRun(), config: CONFIG, repoRoot: REPO_ROOT, runner },
      )

      expect(result.ok).toBe(false)
      expect(runner.exec).not.toHaveBeenCalled()
    },
  )

  it("skips patchCommand on discard decision", async () => {
    const yaml = YAML_WITH_PATCH.replace("baselineMetric: 10", "baselineMetric: 1")
    writeFileSync(yamlPath, yaml)
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("score=5.0")

    const result = await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000007",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.judgeDecision).toBe("discard")
    }
    expect(runner.exec).toHaveBeenCalledTimes(1)
  })

  it("uses rw mount when patchCommand is set", async () => {
    writeFileSync(yamlPath, YAML_WITH_PATCH)
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("score=5.0")

    await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000008",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    const runCall = (runner.exec as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string[]
    const mountArg = runCall.find((a: string) => a.includes(":/work"))
    expect(mountArg).not.toContain(":ro")
  })

  it("uses ro mount when no patchCommand", async () => {
    writeFileSync(yamlPath, YAML_LOWER)
    const vault = makeVaultForRun()
    const runner = makeRunnerMock("score=5.0")

    await runResearch(
      {
        requestId: "00000000-0000-0000-0000-000000000009",
        requestedAt: "2026-04-05T00:00:00Z",
        actor: "cli",
        payload: {
          researchYamlPath: yamlPath,
          hostWorkspace: tmpDir,
          dockerImage: "node:24-bookworm",
        },
      },
      { vault, config: CONFIG, repoRoot: REPO_ROOT, runner },
    )

    const runCall = (runner.exec as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string[]
    const mountArg = runCall.find((a: string) => a.includes(":/work"))
    expect(mountArg).toContain(":ro")
  })
})

describe("fixture research.yaml + metric parsing (no Docker)", () => {
  const FIXTURE_DIR = resolve(__dirname, "../../../../fixtures/labwiki-mini-repo")

  it("fixture research.yaml validates against ResearchConfigSchema", () => {
    const raw = parseYaml(readFileSync(join(FIXTURE_DIR, "research.yaml"), "utf-8"))
    const result = ResearchConfigSchema.safeParse(raw)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.runCommand).toEqual(["node", "run.mjs"])
      expect(result.data.better).toBe("lower")
      expect(result.data.baselineMetric).toBe(1.0)
    }
  })

  it("fixture run.mjs output matches metricRegex from research.yaml", () => {
    const raw = parseYaml(readFileSync(join(FIXTURE_DIR, "research.yaml"), "utf-8"))
    const cfg = ResearchConfigSchema.parse(raw)
    const fixtureOutput = "LABWIKI_METRIC=0.42"
    const re = new RegExp(cfg.metricRegex, "m")
    const m = fixtureOutput.match(re)
    expect(m).not.toBeNull()
    expect(Number(m?.[1])).toBe(0.42)
  })

  it("fixture metric 0.42 is keep vs baseline 1.0 (lower is better)", () => {
    const raw = parseYaml(readFileSync(join(FIXTURE_DIR, "research.yaml"), "utf-8"))
    const cfg = ResearchConfigSchema.parse(raw)
    const metric = 0.42
    expect(cfg.better).toBe("lower")
    expect(cfg.baselineMetric).toBe(1.0)
    expect(metric <= (cfg.baselineMetric ?? Number.NaN)).toBe(true)
  })
})
