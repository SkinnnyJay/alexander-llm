import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { UTF8, VENV_DIR, WINDOWS_PLATFORM } from "../../constants"
import { type Check, passed, Status, warned } from "./check"
import { commandOnPath } from "./tools"

const MARKITDOWN = "markitdown"
/** Python 3.14 and later may break MarkItDown. */
const FIRST_RISKY_PYTHON_MINOR = 14
const PYTHON_VERSION_SCRIPT =
  "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"

function venvMarkitdownBin(root: string): string {
  const dir = join(root, VENV_DIR)
  if (process.platform === WINDOWS_PLATFORM) return join(dir, "Scripts", "markitdown.exe")
  return join(dir, "bin", MARKITDOWN)
}

function venvPythonBin(root: string): string {
  if (process.platform === WINDOWS_PLATFORM) return join(root, VENV_DIR, "Scripts", "python.exe")
  const bin = join(root, VENV_DIR, "bin")
  const python3 = join(bin, "python3")
  return existsSync(python3) ? python3 : join(bin, "python")
}

function venvPythonVersion(root: string): string {
  const python = venvPythonBin(root)
  if (!existsSync(python)) return ""
  try {
    return execFileSync(python, ["-c", PYTHON_VERSION_SCRIPT], { encoding: UTF8 }).trim()
  } catch {
    return ""
  }
}

export function checkMarkitdown(root: string): Check {
  if (commandOnPath(MARKITDOWN)) return passed(MARKITDOWN, "markitdown on PATH")
  if (!existsSync(venvMarkitdownBin(root))) {
    return warned(
      MARKITDOWN,
      "markitdown not found (PDF/Office ingest degraded)",
      "Run: pnpm setup:cli-tools",
    )
  }
  const version = venvPythonVersion(root)
  const risky = version && Number(version.split(".")[1]) >= FIRST_RISKY_PYTHON_MINOR
  const status = risky ? Status.warn : Status.ok
  const message =
    status === Status.warn
      ? `markitdown in .venv (Python ${version} — may break; prefer 3.12)`
      : `markitdown in .venv${version ? ` (Python ${version})` : ""}`
  return { name: MARKITDOWN, status, message }
}
