/**
 * Ensures CLI tools for ingest: MarkItDown + PyMuPDF in repo `.venv`, optional Homebrew poppler/pandoc/tesseract.
 * Uses execFileSync only (no shell) for subprocesses.
 */
import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync, existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

export function commandOnPath(cmd: string): boolean {
  const isWin = process.platform === "win32"
  const r = isWin
    ? spawnSync("where.exe", [cmd], { encoding: "utf-8" })
    : spawnSync("which", [cmd], { encoding: "utf-8" })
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
  const candidates = ["python3.12", "python3.11", "python3.10", "python3", "python"] as const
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
        encoding: "utf-8",
        cwd: root,
      },
    ).trim()
    const minor = Number(ver.split(".")[1])
    const major = Number(ver.split(".")[0])
    if (major === 3 && minor >= 14) {
      console.warn(
        `\n⚠ .venv is Python ${ver}. MarkItDown's \`[all]\` extra often fails to resolve; install Python 3.12 then:\n   rm -rf .venv && pnpm setup:cli-tools\n`,
      )
    }
  } catch {
    /* ignore */
  }
}

function venvPaths(root: string) {
  const dir = join(root, ".venv")
  if (process.platform === "win32") {
    return {
      dir,
      python: join(dir, "Scripts", "python.exe"),
      pip: join(dir, "Scripts", "pip.exe"),
      markitdown: join(dir, "Scripts", "markitdown.exe"),
    }
  }
  const bin = join(dir, "bin")
  const python = existsSync(join(bin, "python3")) ? join(bin, "python3") : join(bin, "python")
  return {
    dir,
    python,
    pip: join(bin, "pip"),
    markitdown: join(bin, "markitdown"),
  }
}

function appendMarkitdownBinEnv(root: string, binPath: string): void {
  for (const name of [".env", ".env.local"] as const) {
    const p = join(root, name)
    if (!existsSync(p)) continue
    const c = readFileSync(p, "utf-8")
    if (/^COMPENDIUM_MARKITDOWN_BIN=/m.test(c)) continue
    appendFileSync(
      p,
      `\n# MarkItDown CLI (added by pnpm run bootstrap — PDF/Office → markdown)\nCOMPENDIUM_MARKITDOWN_BIN=${binPath}\n`,
    )
    console.log(`  Updated ${name} with COMPENDIUM_MARKITDOWN_BIN`)
  }
}

export function ensureMarkitdown(root: string): void {
  if (commandOnPath("markitdown")) {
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

  const pyExe = pythonExecutableForVenv()
  if (!pyExe) {
    console.warn(
      "✗ No suitable Python on PATH — cannot install MarkItDown. Install Python 3.10+ (recommended: `brew install python@3.12`).",
    )
    return
  }

  if (!existsSync(v.dir)) {
    run(
      pyExe,
      ["-m", "venv", ".venv"],
      root,
      `Creating .venv with ${pyExe} (PEP 668–safe; prefer 3.12 for MarkItDown)`,
    )
  }

  warnIfBleedingEdgeVenvPython(root, v)

  if (existsSync(v.pip)) {
    run(v.pip, ["install", "-U", "pip"], root, "Upgrading pip in .venv")
    run(v.pip, ["install", "pymupdf"], root, "Installing PyMuPDF (pymupdf) into .venv")
    try {
      run(
        v.pip,
        ["install", "markitdown[all]>=0.1.5"],
        root,
        "Installing MarkItDown[all] (>=0.1.5) into .venv",
      )
    } catch {
      console.warn("⚠ markitdown[all]>=0.1.5 failed — trying markitdown[all]>=0.1.0 …")
      try {
        run(
          v.pip,
          ["install", "markitdown[all]>=0.1.0"],
          root,
          "Installing MarkItDown[all] (>=0.1.0) into .venv",
        )
      } catch {
        console.warn(
          "⚠ Falling back to unpinned markitdown (avoid — use Python 3.12 .venv if you see 0.0.x) …",
        )
        run(
          v.pip,
          ["install", "markitdown"],
          root,
          "Installing markitdown (fallback, no extras pin)",
        )
      }
    }
  } else {
    run(v.python, ["-m", "pip", "install", "-U", "pip"], root, "Bootstrapping pip in .venv")
    run(
      v.python,
      ["-m", "pip", "install", "pymupdf"],
      root,
      "Installing PyMuPDF (pymupdf) into .venv",
    )
    try {
      run(
        v.python,
        ["-m", "pip", "install", "markitdown[all]>=0.1.5"],
        root,
        "Installing MarkItDown[all] (>=0.1.5) into .venv",
      )
    } catch {
      console.warn("⚠ markitdown[all]>=0.1.5 failed — trying markitdown[all]>=0.1.0 …")
      try {
        run(
          v.python,
          ["-m", "pip", "install", "markitdown[all]>=0.1.0"],
          root,
          "Installing MarkItDown[all] (>=0.1.0) into .venv",
        )
      } catch {
        console.warn("⚠ Falling back to unpinned markitdown …")
        run(
          v.python,
          ["-m", "pip", "install", "markitdown"],
          root,
          "Installing markitdown (fallback)",
        )
      }
    }
  }

  if (!existsSync(v.markitdown)) {
    console.warn("✗ markitdown not found under .venv after install — check errors above.")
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
      "ℹ No .venv — install PyMuPDF with `pip install pymupdf` on the Python used for ingest, or run full `pnpm run bootstrap`.",
    )
    return
  }
  try {
    if (existsSync(v.pip)) {
      run(v.pip, ["install", "pymupdf"], root, "Ensuring PyMuPDF (pymupdf) in .venv")
    } else {
      run(
        v.python,
        ["-m", "pip", "install", "pymupdf"],
        root,
        "Ensuring PyMuPDF (pymupdf) in .venv",
      )
    }
  } catch {
    console.warn("⚠ pip install pymupdf failed — PDF ingest may skip the PyMuPDF path.")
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
    run("brew", ["install", formula], root, `Installing ${formula} (provides ${binary})`)
  } catch {
    console.warn(`⚠ brew install ${formula} failed — install manually if you need ${binary}.`)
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
