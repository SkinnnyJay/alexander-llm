import { randomBytes } from "node:crypto"
import { existsSync, linkSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { createLogger } from "@alexander-llm/logging"
import { UTF8 } from "./encoding"

const logger = createLogger("web:session")
const SECRET_BYTES = 32
const MIN_SECRET_CHARS = 32
const FILE_MODE = 0o600
const DIR_MODE = 0o700
const SECRET_FILE = "session-secret"

/** Directory for state the web app writes itself (session secret, revocations). */
export function dataDir(): string {
  return process.env.COMP_DATA_DIR || join(process.cwd(), ".compendium")
}

export function ensureDataDir(): string {
  const dir = dataDir()
  mkdirSync(dir, { recursive: true, mode: DIR_MODE })
  return dir
}

function isPublic(): boolean {
  return process.env.COMP_PUBLIC_MODE === "1"
}

let cached: { key: string; secret: string } | undefined

/**
 * The key that signs session cookies. It is never the web password.
 * Public mode requires `COMP_SESSION_SECRET`; local mode generates one and keeps it in the
 * data directory, unless the variable is set.
 */
export function getSessionSecret(): string {
  const fromEnv = process.env.COMP_SESSION_SECRET
  if (fromEnv) {
    if (fromEnv.length < MIN_SECRET_CHARS) {
      throw new Error(`COMP_SESSION_SECRET must be at least ${MIN_SECRET_CHARS} characters`)
    }
    if (fromEnv === process.env.COMP_WEB_AUTH_PASSWORD) {
      throw new Error("COMP_SESSION_SECRET must differ from COMP_WEB_AUTH_PASSWORD")
    }
    return fromEnv
  }
  if (isPublic())
    throw new Error(
      "COMP_SESSION_SECRET is required in public mode: set it to at least 32 random characters (openssl rand -hex 32), different from COMP_WEB_AUTH_PASSWORD",
    )

  const path = join(dataDir(), SECRET_FILE)
  if (cached?.key === path) return cached.secret
  if (!existsSync(path)) {
    ensureDataDir()
    const tmp = `${path}.${process.pid}.tmp`
    writeFileSync(tmp, randomBytes(SECRET_BYTES).toString("hex"), { mode: FILE_MODE })
    try {
      // A hard link fails when another process created the file first, so both agree.
      linkSync(tmp, path)
      logger.info({ path }, "generated a session secret (set COMP_SESSION_SECRET to override)")
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err
    } finally {
      unlinkSync(tmp)
    }
  }
  const secret = readFileSync(path, UTF8).trim()
  cached = { key: path, secret }
  return secret
}

/** Test hook: forget the cached local secret. */
export function resetSessionSecretCache(): void {
  cached = undefined
}
