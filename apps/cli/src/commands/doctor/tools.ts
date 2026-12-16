import { execFileSync, spawnSync } from "node:child_process"
import { UTF8, WINDOWS_PLATFORM } from "../../constants"
import { type Check, failed, passed, warned } from "./check"

const MIN_NODE_MAJOR = 22
const DOCKER_TIMEOUT_MS = 3000
const NODE = "node"
const PNPM = "pnpm"
const DOCKER = "docker"

export const VERSION_FLAG = "--version"

export function commandOnPath(cmd: string): boolean {
  const lookup = process.platform === WINDOWS_PLATFORM ? "where.exe" : "which"
  return spawnSync(lookup, [cmd], { encoding: UTF8 }).status === 0
}

function versionOf(file: string): string | null {
  try {
    return execFileSync(file, [VERSION_FLAG], { encoding: UTF8 }).trim()
  } catch {
    return null
  }
}

export function checkNode(): Check {
  const raw = versionOf(process.execPath)
  if (!raw) return failed(NODE, "node not found on PATH")
  const major = Number(raw.match(/^v(\d+)/)?.[1] ?? 0)
  if (major < MIN_NODE_MAJOR) {
    return failed(
      NODE,
      `Node ${raw} — requires ≥ 22`,
      "Install Node 22+ (nvm, fnm, or https://nodejs.org)",
    )
  }
  return passed(NODE, raw)
}

export function checkPnpm(): Check {
  if (!commandOnPath(PNPM)) {
    return failed(PNPM, "pnpm not found on PATH", "npm install -g pnpm")
  }
  const version = versionOf(PNPM)
  return passed(PNPM, version === null ? "pnpm on PATH" : `pnpm ${version}`)
}

export function checkGit(): Check {
  if (!commandOnPath("git")) {
    const hint =
      process.platform === "darwin"
        ? "xcode-select --install  or  brew install git"
        : "apt install git"
    return failed("git", "git not found on PATH", hint)
  }
  return passed("git", versionOf("git") ?? "git on PATH")
}

export function checkDocker(): Check {
  if (!commandOnPath(DOCKER)) {
    return warned(
      DOCKER,
      "docker not found — needed only for `compendium research`",
      "Install Docker Desktop or Docker Engine",
    )
  }
  try {
    execFileSync(DOCKER, ["info"], {
      encoding: UTF8,
      stdio: "pipe",
      timeout: DOCKER_TIMEOUT_MS,
    })
    return passed(DOCKER, "docker daemon reachable")
  } catch {
    return warned(
      DOCKER,
      "docker on PATH but daemon not running — needed only for `compendium research`",
    )
  }
}
