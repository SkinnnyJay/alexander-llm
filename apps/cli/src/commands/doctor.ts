/**
 * `compendium doctor` — environment health checks.
 *
 * Helpers for commandOnPath / venvPaths are intentionally inlined here
 * (mirroring scripts/ensure-cli-tools.ts) to stay within the CLI package
 * boundary without crossing rootDir. ensureVaultReady comes from @alexander-llm/vault.
 */
import { existsSync, copyFileSync, readFileSync } from "fs"
import { join, resolve } from "path"
import { spawnSync, execFileSync } from "child_process"
import chalk from "chalk"
import { ensureVaultReady } from "@alexander-llm/vault"

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type CheckStatus = "ok" | "warn" | "fail"

export interface Check {
  name: string
  status: CheckStatus
  message: string
  fixHint?: string
}

export interface DoctorReport {
  timestamp: string
  platform: string
  checks: Check[]
  critical: boolean
}

// ---------------------------------------------------------------------------
// Low-level helpers (mirrors scripts/ensure-cli-tools.ts — no duplication of
// install logic, only detection)
// ---------------------------------------------------------------------------

function commandOnPath(cmd: string): boolean {
  const r =
    process.platform === "win32"
      ? spawnSync("where.exe", [cmd], { encoding: "utf-8" })
      : spawnSync("which", [cmd], { encoding: "utf-8" })
  return r.status === 0
}

function venvMarkitdownBin(root: string): string {
  const dir = join(root, ".venv")
  if (process.platform === "win32") return join(dir, "Scripts", "markitdown.exe")
  return join(dir, "bin", "markitdown")
}

function venvPythonBin(root: string): string {
  const bin = join(root, ".venv", "bin")
  if (process.platform === "win32") return join(root, ".venv", "Scripts", "python.exe")
  const p3 = join(bin, "python3")
  return existsSync(p3) ? p3 : join(bin, "python")
}

function nodeVersion(): string | null {
  try {
    return execFileSync(process.execPath, ["--version"], { encoding: "utf-8" }).trim()
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Individual checks
// ---------------------------------------------------------------------------

function checkNode(): Check {
  const raw = nodeVersion()
  if (!raw) return { name: "node", status: "fail", message: "node not found on PATH" }
  const match = raw.match(/^v(\d+)/)
  const major = match ? Number(match[1]) : 0
  if (major < 22) {
    return {
      name: "node",
      status: "fail",
      message: `Node ${raw} — requires ≥ 22`,
      fixHint: "Install Node 22+ (nvm, fnm, or https://nodejs.org)",
    }
  }
  return { name: "node", status: "ok", message: raw }
}

function checkPnpm(): Check {
  if (!commandOnPath("pnpm")) {
    return {
      name: "pnpm",
      status: "fail",
      message: "pnpm not found on PATH",
      fixHint: "npm install -g pnpm",
    }
  }
  try {
    const v = execFileSync("pnpm", ["--version"], { encoding: "utf-8" }).trim()
    return { name: "pnpm", status: "ok", message: `pnpm ${v}` }
  } catch {
    return { name: "pnpm", status: "ok", message: "pnpm on PATH" }
  }
}

function checkGit(): Check {
  if (!commandOnPath("git")) {
    return {
      name: "git",
      status: "fail",
      message: "git not found on PATH",
      fixHint: process.platform === "darwin" ? "xcode-select --install  or  brew install git" : "apt install git",
    }
  }
  try {
    const v = execFileSync("git", ["--version"], { encoding: "utf-8" }).trim()
    return { name: "git", status: "ok", message: v }
  } catch {
    return { name: "git", status: "ok", message: "git on PATH" }
  }
}

function checkVault(vaultPath: string): Check {
  const resolved = resolve(vaultPath)
  if (!existsSync(resolved)) {
    return {
      name: "vault",
      status: "fail",
      message: `Vault directory missing: ${resolved}`,
      fixHint: "Run: compendium doctor --fix  or  pnpm setup:vault",
    }
  }
  const gitDir = join(resolved, ".git")
  if (!existsSync(gitDir)) {
    return {
      name: "vault",
      status: "fail",
      message: `Vault at ${resolved} exists but has no .git — not initialized`,
      fixHint: "Run: compendium doctor --fix  or  pnpm setup:vault",
    }
  }
  return { name: "vault", status: "ok", message: `${resolved} (.git present)` }
}

function checkEnv(root: string): Check {
  const envPath = join(root, ".env")
  const examplePath = join(root, ".env.example")
  if (!existsSync(envPath)) {
    const hasExample = existsSync(examplePath)
    return {
      name: "dotenv",
      status: "warn",
      message: ".env not found (using process.env / defaults)",
      fixHint: hasExample ? "Run: compendium doctor --fix  (copies .env.example → .env)" : "Create .env from .env.example",
    }
  }
  return { name: "dotenv", status: "ok", message: ".env present" }
}

function checkLlmConsistency(): Check {
  const openai = process.env["OPENAI_API_KEY"]
  const anthropic = process.env["ANTHROPIC_API_KEY"]
  const provider = process.env["COMP_LLM_PROVIDER"]

  const hasOpenai = Boolean(openai && openai.trim())
  const hasAnthropic = Boolean(anthropic && anthropic.trim())
  const bothSet = hasOpenai && hasAnthropic

  if (!hasOpenai && !hasAnthropic) {
    return { name: "llm", status: "warn", message: "No LLM API key — offline/deterministic mode only" }
  }

  if (bothSet && !provider) {
    return {
      name: "llm",
      status: "warn",
      message: "Both OPENAI_API_KEY and ANTHROPIC_API_KEY set but COMP_LLM_PROVIDER not specified",
      fixHint: "Set COMP_LLM_PROVIDER=openai or COMP_LLM_PROVIDER=anthropic in .env",
    }
  }

  if (provider && provider !== "openai" && provider !== "anthropic") {
    return {
      name: "llm",
      status: "warn",
      message: `COMP_LLM_PROVIDER=${provider} is not recognized (expected openai or anthropic)`,
    }
  }

  const active = provider ?? (hasOpenai ? "openai" : "anthropic")
  return { name: "llm", status: "ok", message: `Provider: ${active}` }
}

function checkMarkitdown(root: string): Check {
  if (commandOnPath("markitdown")) {
    return { name: "markitdown", status: "ok", message: "markitdown on PATH" }
  }
  const venvBin = venvMarkitdownBin(root)
  if (existsSync(venvBin)) {
    const pyBin = venvPythonBin(root)
    let pyVer = ""
    if (existsSync(pyBin)) {
      try {
        pyVer = execFileSync(pyBin, ["-c", "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"], {
          encoding: "utf-8",
        }).trim()
      } catch {
        /* ignore */
      }
    }
    const status: CheckStatus = pyVer && Number(pyVer.split(".")[1]) >= 14 ? "warn" : "ok"
    const msg =
      status === "warn"
        ? `markitdown in .venv (Python ${pyVer} — may break; prefer 3.12)`
        : `markitdown in .venv${pyVer ? ` (Python ${pyVer})` : ""}`
    return { name: "markitdown", status, message: msg }
  }
  return {
    name: "markitdown",
    status: "warn",
    message: "markitdown not found (PDF/Office ingest degraded)",
    fixHint: "Run: pnpm setup:cli-tools",
  }
}

async function checkRedis(): Promise<Check> {
  const redisUrl = process.env["REDIS_URL"]
  if (!redisUrl) {
    return { name: "redis", status: "ok", message: "REDIS_URL not set (sync-only mode — workers disabled)" }
  }
  try {
    const url = new URL(redisUrl)
    const net = await import("net")
    const host = url.hostname || "localhost"
    const port = Number(url.port) || 6379
    return await new Promise<Check>((resolve) => {
      const socket = net.createConnection({ host, port, timeout: 2000 }, () => {
        socket.destroy()
        resolve({ name: "redis", status: "ok", message: `Redis reachable at ${host}:${port}` })
      })
      socket.on("error", () => {
        socket.destroy()
        resolve({
          name: "redis",
          status: "warn",
          message: `Redis unreachable at ${host}:${port} (workers will fail)`,
          fixHint: "Start Redis: docker compose --profile worker up redis -d",
        })
      })
      socket.on("timeout", () => {
        socket.destroy()
        resolve({
          name: "redis",
          status: "warn",
          message: `Redis timeout at ${host}:${port}`,
          fixHint: "Start Redis: docker compose --profile worker up redis -d",
        })
      })
    })
  } catch {
    return {
      name: "redis",
      status: "warn",
      message: `Invalid REDIS_URL: ${redisUrl}`,
      fixHint: "Set REDIS_URL=redis://localhost:6379 in .env",
    }
  }
}

function checkVaultRemote(): Check {
  const vaultPath = process.env["VAULT_PATH"] ?? "./labwiki/vault"
  const resolved = resolve(vaultPath)
  try {
    const result = execFileSync("git", ["-C", resolved, "remote"], {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim()
    if (!result) {
      return {
        name: "vault-remote",
        status: "warn",
        message: "No git remote configured for vault (no offsite backup)",
        fixHint: "git -C " + resolved + " remote add origin <url>  or use scripts/vault-backup.sh",
      }
    }
    return { name: "vault-remote", status: "ok", message: `Remote(s): ${result.split("\n").join(", ")}` }
  } catch {
    return { name: "vault-remote", status: "ok", message: "vault remote check skipped (no .git)" }
  }
}

function checkDocker(): Check {
  if (!commandOnPath("docker")) {
    return {
      name: "docker",
      status: "warn",
      message: "docker not found — needed only for `compendium research`",
      fixHint: "Install Docker Desktop or Docker Engine",
    }
  }
  try {
    execFileSync("docker", ["info"], {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      timeout: 3_000,
    })
    return { name: "docker", status: "ok", message: "docker daemon reachable" }
  } catch {
    return {
      name: "docker",
      status: "warn",
      message: "docker on PATH but daemon not running — needed only for `compendium research`",
    }
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function runDoctorChecks(root: string): Promise<DoctorReport> {
  const vaultPath = process.env["VAULT_PATH"] ?? "./labwiki/vault"

  const checks: Check[] = [
    checkNode(),
    checkPnpm(),
    checkGit(),
    checkVault(vaultPath),
    checkEnv(root),
    checkLlmConsistency(),
    checkMarkitdown(root),
    checkDocker(),
    await checkRedis(),
    checkVaultRemote(),
  ]

  const critical = checks.some((c) => c.status === "fail")

  return {
    timestamp: new Date().toISOString(),
    platform: `${process.platform} ${process.arch}`,
    checks,
    critical,
  }
}

export async function runDoctorFix(root: string): Promise<void> {
  console.log(chalk.bold("doctor --fix: applying non-destructive fixes…\n"))

  // 1. Create .env from .env.example if missing
  const envPath = join(root, ".env")
  const examplePath = join(root, ".env.example")
  if (!existsSync(envPath) && existsSync(examplePath)) {
    copyFileSync(examplePath, envPath)
    console.log(chalk.green("  ✓ Created .env from .env.example"))
    console.log(chalk.dim("    Review and fill in secrets (API keys) before using LLM features."))
  } else if (existsSync(envPath)) {
    console.log(chalk.dim("  ○ .env already exists — skipped"))
  } else {
    console.log(chalk.yellow("  ✗ .env.example not found — create .env manually"))
  }

  // 2. Initialize vault if missing
  const vaultPath = process.env["VAULT_PATH"] ?? "./labwiki/vault"
  const resolved = resolve(vaultPath)
  const gitDir = join(resolved, ".git")

  if (!existsSync(gitDir)) {
    console.log(chalk.dim(`\n  Initializing vault at ${resolved}…`))
    await ensureVaultReady(resolved)
    console.log(chalk.green(`  ✓ Vault initialized at ${resolved}`))
    console.log(chalk.dim("    Run `pnpm setup:vault` to add initial folder structure and commit."))
  } else {
    console.log(chalk.dim("  ○ Vault already initialized — skipped"))
  }

  console.log("")
}

export function printDoctorReport(report: DoctorReport): void {
  const icon: Record<CheckStatus, string> = { ok: chalk.green("✓"), warn: chalk.yellow("⚠"), fail: chalk.red("✗") }

  console.log(chalk.bold(`\ncompendium doctor  (${report.platform})\n`))
  for (const c of report.checks) {
    const prefix = icon[c.status]
    console.log(`  ${prefix}  ${chalk.bold(c.name.padEnd(14))} ${c.message}`)
    if (c.fixHint && c.status !== "ok") {
      console.log(chalk.dim(`              → ${c.fixHint}`))
    }
  }
  console.log("")

  if (report.critical) {
    console.log(chalk.red("  One or more critical checks failed. Run: compendium doctor --fix\n"))
  } else {
    const warns = report.checks.filter((c) => c.status === "warn").length
    if (warns > 0) {
      console.log(chalk.yellow(`  ${warns} warning(s). Run: compendium doctor --fix  to resolve auto-fixable issues.\n`))
    } else {
      console.log(chalk.green("  All checks passed.\n"))
    }
  }
}
