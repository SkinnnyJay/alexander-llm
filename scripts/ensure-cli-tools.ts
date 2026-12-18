/**
 * Ensures CLI tools for ingest: MarkItDown + PyMuPDF in repo `.venv`, optional Homebrew poppler/pandoc/tesseract.
 * Uses execFileSync only (no shell) for subprocesses.
 */
import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const UTF8 = "utf-8"
const VENV_DIR = ".venv"
const MARKITDOWN = "markitdown"
const PYMUPDF = "pymupdf"
const INSTALL = "install"
const PYTHON3 = "python3"
const SCRIPTS_DIR = "Scripts"
const RISKY_PYTHON_MAJOR = 3
const FIRST_RISKY_PYTHON_MINOR = 14

export function commandOnPath(cmd: string): boolean {
  const isWin = process.platform === "win32"
  const r = isWin
    ? spawnSync("where.exe", [cmd], { encoding: UTF8 })
    : spawnSync("which", [cmd], { encoding: UTF8 })
  return r.status === 0
}

function run(file: string, args: string[], cwd: string, label: string) {
  console.log(`\n→ ${label}`)
  execFileSync(file, args, { cwd, stdio: "inherit" })
}

/**
 * Prefer 3.12 / 3.11 / 3.10 for `.venv`: Python 3.14 often breaks `markitdown[all]` resolution
 * (pip falls back to ancient 0.0.2 which has no `[all]` extra).
 */
function pythonExecutableForVenv(): string | null {
  const candidates = ["python3.12", "python3.11", "python3.10", PYTHON3, "python"]
  for (const c of candidates) {
    if (commandOnPath(c)) return c
  }
  return null
}

function warnIfBleedingEdgeVenvPython(root: string, v: ReturnType<typeof venvPaths>): void {
  if (!existsSync(v.python)) return
  try {
    const ver = execFileSync(
      v.python,
      ["-c", "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')"],
      {
        encoding: UTF8,
        cwd: root,
      },
    ).trim()
    const minor = Number(ver.split(".")[1])
    const major = Number(ver.split(".")[0])
    if (major === RISKY_PYTHON_MAJOR && minor >= FIRST_RISKY_PYTHON_MINOR) {
      console.warn(
        `\n⚠ .venv is Python ${ver}. MarkItDown's \`[all]\` extra often fails to resolve; install Python 3.12 then:\n   rm -rf .venv && pnpm setup:cli-tools\n`,
      )
    }
  } catch {
    /* ignore */
  }
}

function venvPaths(root: string) {
  const dir = join(root, VENV_DIR)
  if (process.platform === "win32") {
    return {
      dir,
      python: join(dir, SCRIPTS_DIR, "python.exe"),
      pip: join(dir, SCRIPTS_DIR, "pip.exe"),
      markitdown: join(dir, SCRIPTS_DIR, "markitdown.exe"),
    }
  }
  const bin = join(dir, "bin")
  const python = existsSync(join(bin, PYTHON3)) ? join(bin, PYTHON3) : join(bin, "python")
  return {
    dir,
    python,
    pip: join(bin, "pip"),
    markitdown: join(bin, MARKITDOWN),
  }
}

function appendMarkitdownBinEnv(root: string, binPath: string): void {
  for (const name of [".env", ".env.local"] as const) {
    const p = join(root, name)
    if (!existsSync(p)) continue
    const c = readFileSync(p, UTF8)
    if (/^COMPENDIUM_MARKITDOWN_BIN=/m.test(c)) continue
    appendFileSync(
      p,
      `\n# MarkItDown CLI (added by pnpm run bootstrap: PDF/Office to markdown)\nCOMPENDIUM_MARKITDOWN_BIN=${binPath}\n`,
    )
    console.log(`  Updated ${name} with COMPENDIUM_MARKITDOWN_BIN`)
  }
}

interface Installer {
  file: string
  prefix: string[]
  pipLabel: string
  fallbackWarning: string
  fallbackLabel: string
}

type Venv = ReturnType<typeof venvPaths>

/** Uses the venv's pip script when present, otherwise `python -m pip`. */
function installerFor(v: Venv): Installer {
  if (existsSync(v.pip)) {
    return {
      file: v.pip,
      prefix: [],
      pipLabel: "Upgrading pip in .venv",
      fallbackWarning:
        "⚠ Falling back to unpinned markitdown (avoid; use a Python 3.12 .venv if you see 0.0.x) …",
      fallbackLabel: "Installing markitdown (fallback, no extras pin)",
    }
  }
  return {
    file: v.python,
    prefix: ["-m", "pip"],
    pipLabel: "Bootstrapping pip in .venv",
    fallbackWarning: "⚠ Falling back to unpinned markitdown …",
    fallbackLabel: "Installing markitdown (fallback)",
  }
}

function pipInstall(installer: Installer, args: string[], root: string, label: string): void {
  run(installer.file, [...installer.prefix, INSTALL, ...args], root, label)
}

function installMarkitdown(installer: Installer, root: string): void {
  const attempt = (version: string) =>
    pipInstall(
      installer,
      [`markitdown[all]>=${version}`],
      root,
      `Installing MarkItDown[all] (>=${version}) into .venv`,
    )
  try {
    attempt("0.1.5")
  } catch {
    console.warn("⚠ markitdown[all]>=0.1.5 failed, trying markitdown[all]>=0.1.0 …")
    try {
      attempt("0.1.0")
    } catch {
      console.warn(installer.fallbackWarning)
      pipInstall(installer, [MARKITDOWN], root, installer.fallbackLabel)
    }
  }
}

/** Creates `.venv` if needed; false when no suitable Python exists. */
function createVenv(root: string, v: Venv): boolean {
  const pyExe = pythonExecutableForVenv()
  if (!pyExe) {
    console.warn(
      "✗ No suitable Python on PATH, so cannot install MarkItDown. Install Python 3.10+ (recommended: `brew install python@3.12`).",
    )
    return false
  }
  if (existsSync(v.dir)) return true
  run(
    pyExe,
    ["-m", "venv", VENV_DIR],
    root,
    `Creating .venv with ${pyExe} (PEP 668–safe; prefer 3.12 for MarkItDown)`,
  )
  return true
}

export function ensureMarkitdown(root: string): void {
  if (commandOnPath(MARKITDOWN)) {
    console.log("✓ markitdown on PATH")
    return
  }

  const v = venvPaths(root)
  if (existsSync(v.markitdown)) {
    console.log("✓ markitdown in .venv")
    warnIfBleedingEdgeVenvPython(root, v)
    appendMarkitdownBinEnv(root, v.markitdown)
    return
  }

  if (!createVenv(root, v)) return
  warnIfBleedingEdgeVenvPython(root, v)

  const installer = installerFor(v)
  pipInstall(installer, ["-U", "pip"], root, installer.pipLabel)
  pipInstall(installer, [PYMUPDF], root, "Installing PyMuPDF (pymupdf) into .venv")
  installMarkitdown(installer, root)

  if (!existsSync(v.markitdown)) {
    console.warn("✗ markitdown not found under .venv after install. Check errors above.")
    return
  }

  appendMarkitdownBinEnv(root, v.markitdown)
  console.log(`✓ MarkItDown ready: ${v.markitdown}`)
}

/** Idempotent: add PyMuPDF for `scripts/pymupdf_extract.py` when `.venv` exists. */
function ensurePymupdfIntoVenv(root: string): void {
  const v = venvPaths(root)
  if (!existsSync(v.dir)) {
    console.log(
      "ℹ No .venv. Install PyMuPDF with `pip install pymupdf` on the Python used for ingest, or run full `pnpm run bootstrap`.",
    )
    return
  }
  try {
    pipInstall(installerFor(v), [PYMUPDF], root, "Ensuring PyMuPDF (pymupdf) in .venv")
  } catch {
    console.warn("⚠ pip install pymupdf failed, so PDF ingest may skip the PyMuPDF path.")
  }
}

function ensureBrewPackage(formula: string, binary: string, root: string): void {
  if (commandOnPath(binary)) {
    console.log(`✓ ${binary} on PATH`)
    return
  }
  if (process.platform !== "darwin" || !commandOnPath("brew")) {
    console.log(
      `ℹ Skipping ${formula} (macOS + Homebrew not both available; install ${binary} yourself if needed)`,
    )
    return
  }
  try {
    run("brew", [INSTALL, formula], root, `Installing ${formula} (provides ${binary})`)
  } catch {
    console.warn(`⚠ brew install ${formula} failed. Install manually if you need ${binary}.`)
  }
}

export function ensureOptionalIngestClis(root: string): void {
  ensureBrewPackage("poppler", "pdftotext", root)
  ensureBrewPackage("poppler", "pdftoppm", root)
  ensureBrewPackage("tesseract", "tesseract", root)
  ensureBrewPackage("pandoc", "pandoc", root)
}

export function ensureGit(): void {
  if (!commandOnPath("git")) {
    console.error("✗ git is required for the vault. Install git and re-run setup.")
    process.exit(1)
  }
  console.log("✓ git on PATH")
}

export function ensureCliTools(root: string): void {
  console.log("\n=== CLI tools (ingest) ===\n")
  ensureGit()
  ensureMarkitdown(root)
  ensurePymupdfIntoVenv(root)
  ensureOptionalIngestClis(root)
}
