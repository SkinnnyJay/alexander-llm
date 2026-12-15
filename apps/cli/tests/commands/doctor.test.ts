import { describe, it, expect, vi, afterEach } from "vitest"
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import type { DoctorReport } from "../../src/commands/doctor.js"

// We use a temp dir as repo root so .env / vault absence is predictable
let tmpRoot: string

afterEach(() => {
  if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true })
  delete process.env["VAULT_PATH"]
  delete process.env["OPENAI_API_KEY"]
  delete process.env["ANTHROPIC_API_KEY"]
  delete process.env["COMP_LLM_PROVIDER"]
})

describe("runDoctorChecks", () => {
  it("returns a valid DoctorReport shape", async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), "doctor-test-"))

    const { runDoctorChecks } = await import("../../src/commands/doctor.js")
    const report: DoctorReport = await runDoctorChecks(tmpRoot)

    expect(typeof report.timestamp).toBe("string")
    expect(new Date(report.timestamp).getTime()).not.toBeNaN()
    expect(typeof report.platform).toBe("string")
    expect(typeof report.critical).toBe("boolean")
    expect(Array.isArray(report.checks)).toBe(true)
    expect(report.checks.length).toBeGreaterThan(0)

    for (const c of report.checks) {
      expect(typeof c.name).toBe("string")
      expect(["ok", "warn", "fail"]).toContain(c.status)
      expect(typeof c.message).toBe("string")
    }
  })

  it("has named checks for required tools", async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), "doctor-test-"))
    const { runDoctorChecks } = await import("../../src/commands/doctor.js")
    const report = await runDoctorChecks(tmpRoot)
    const names = report.checks.map((c) => c.name)

    expect(names).toContain("node")
    expect(names).toContain("pnpm")
    expect(names).toContain("git")
    expect(names).toContain("vault")
    expect(names).toContain("dotenv")
    expect(names).toContain("llm")
    expect(names).toContain("markitdown")
    expect(names).toContain("docker")
  })

  it("node check passes when running under node 22+", async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), "doctor-test-"))
    const { runDoctorChecks } = await import("../../src/commands/doctor.js")
    const report = await runDoctorChecks(tmpRoot)
    const node = report.checks.find((c) => c.name === "node")!
    // We're running tests under the project's node — should be >= 22
    expect(node.status).toBe("ok")
  })

  it("vault check fails when VAULT_PATH has no .git", async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), "doctor-test-"))
    const fakeVault = join(tmpRoot, "vault")
    mkdirSync(fakeVault, { recursive: true })
    process.env["VAULT_PATH"] = fakeVault

    const { runDoctorChecks } = await import("../../src/commands/doctor.js")
    const report = await runDoctorChecks(tmpRoot)
    const vaultCheck = report.checks.find((c) => c.name === "vault")!

    expect(vaultCheck.status).toBe("fail")
    expect(report.critical).toBe(true)
  })

  it("skips the remote check silently when VAULT_PATH is not a git repository", async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), "doctor-test-"))
    const fakeVault = join(tmpRoot, "vault")
    mkdirSync(fakeVault, { recursive: true })
    process.env["VAULT_PATH"] = fakeVault
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true)

    const { runDoctorChecks } = await import("../../src/commands/doctor.js")
    await runDoctorChecks(tmpRoot)

    expect(stderr).not.toHaveBeenCalled()
    stderr.mockRestore()
  })

  it("llm check warns when both keys set but no provider", async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), "doctor-test-"))
    process.env["OPENAI_API_KEY"] = "sk-test-openai"
    process.env["ANTHROPIC_API_KEY"] = "sk-ant-test"
    delete process.env["COMP_LLM_PROVIDER"]

    const { runDoctorChecks } = await import("../../src/commands/doctor.js")
    const report = await runDoctorChecks(tmpRoot)
    const llm = report.checks.find((c) => c.name === "llm")!

    expect(llm.status).toBe("warn")
    expect(llm.message).toMatch(/COMP_LLM_PROVIDER/)
  })

  it("--json shape: JSON.stringify round-trips cleanly", async () => {
    tmpRoot = mkdtempSync(join(tmpdir(), "doctor-test-"))
    const { runDoctorChecks } = await import("../../src/commands/doctor.js")
    const report = await runDoctorChecks(tmpRoot)
    const json = JSON.stringify(report, null, 2)
    const parsed: DoctorReport = JSON.parse(json)

    expect(parsed.checks.length).toBe(report.checks.length)
    expect(parsed.critical).toBe(report.critical)
  })
})
