import { createHmac } from "node:crypto"
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { createLogger } from "@alexander-llm/logging"
import type { SessionParts } from "../session"
import { UTF8 } from "./encoding"
import { ensureDataDir, getSessionSecret } from "./session-secret"

const logger = createLogger("web:session-store")
const STATE_FILE = "sessions.json"

interface SessionState {
  /** HMAC of the web password under the session secret; a change revokes older sessions. */
  fingerprint: string
  /** Sessions issued before this time (ms) are revoked. */
  notBefore: number
  /** Logged-out session ids, kept until the session would have expired anyway. */
  revoked: Record<string, number>
}

let cache: { path: string; mtimeMs: number; state: SessionState } | undefined

function statePath(): string {
  return join(ensureDataDir(), STATE_FILE)
}

function passwordFingerprint(): string {
  const password = process.env.COMP_WEB_AUTH_PASSWORD ?? ""
  return createHmac("sha256", getSessionSecret()).update(`password:${password}`).digest("hex")
}

function readState(path: string): SessionState | undefined {
  if (!existsSync(path)) return undefined
  const mtimeMs = statSync(path).mtimeMs
  if (cache?.path === path && cache.mtimeMs === mtimeMs) return cache.state
  try {
    const parsed = JSON.parse(readFileSync(path, UTF8)) as Partial<SessionState>
    const state: SessionState = {
      fingerprint: String(parsed.fingerprint ?? ""),
      notBefore: Number(parsed.notBefore ?? 0),
      revoked: parsed.revoked ?? {},
    }
    cache = { path, mtimeMs, state }
    return state
  } catch {
    // Unreadable revocation state must not revive logged-out sessions: revoke them all.
    logger.error({ path }, "session state is corrupt; revoking all existing sessions")
    return { fingerprint: "", notBefore: Date.now(), revoked: {} }
  }
}

function writeState(path: string, state: SessionState): void {
  const now = Date.now()
  for (const [id, expires] of Object.entries(state.revoked)) {
    if (expires < now) delete state.revoked[id]
  }
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 })
  renameSync(tmp, path)
  cache = { path, mtimeMs: statSync(path).mtimeMs, state }
}

/** Current state; a changed web password bumps `notBefore` so older sessions stop working. */
function currentState(): { path: string; state: SessionState } {
  const path = statePath()
  const fingerprint = passwordFingerprint()
  const existing = readState(path)
  const state = existing ?? { fingerprint, notBefore: 0, revoked: {} }
  if (!existing || state.fingerprint !== fingerprint) {
    if (existing && state.fingerprint !== "") state.notBefore = Date.now()
    state.fingerprint = fingerprint
    writeState(path, state)
  }
  return { path, state }
}

/** True when the session was logged out, or issued before the password last changed. */
export function isRevoked(session: SessionParts): boolean {
  const { state } = currentState()
  return session.issuedAt < state.notBefore || session.sessionId in state.revoked
}

/** Revokes one session until its natural expiry. */
export function revokeSession(session: SessionParts): void {
  const { path, state } = currentState()
  state.revoked[session.sessionId] = session.expires
  writeState(path, state)
}
