import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import {
  COOKIE_NAME,
  isLiveSession,
  isProduction,
  parseSessionValue,
  sessionPayload,
} from "../session"
import { getSessionSecret } from "./session-secret"
import { isRevoked, revokeSession } from "./session-store"

const HASH = "sha256"
const SECONDS_PER_DAY = 86_400
const SESSION_DAYS = 1
const SESSION_ID_BYTES = 16
const MAX_AGE_S = SECONDS_PER_DAY * SESSION_DAYS
const MS_PER_SECOND = 1000

export const MIN_PUBLIC_PASSWORD_CHARS = 12

function getPassword(): string {
  const pw = process.env.COMP_WEB_AUTH_PASSWORD
  if (!pw) throw new Error("COMP_WEB_AUTH_PASSWORD not set")
  if (isPublicMode() && pw.length < MIN_PUBLIC_PASSWORD_CHARS) {
    throw new Error(
      `COMP_WEB_AUTH_PASSWORD must be at least ${MIN_PUBLIC_PASSWORD_CHARS} characters in public mode`,
    )
  }
  return pw
}

export function isPublicMode(): boolean {
  return process.env.COMP_PUBLIC_MODE === "1"
}

function sign(payload: string, secret: string): string {
  return createHmac(HASH, secret).update(payload).digest("hex")
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"))
  } catch {
    return false
  }
}

/** Verify raw cookie value `ok|expires|issuedAt|id|sig`: signature, expiry and revocation. */
export function verifySessionValue(value: string, secret = getSessionSecret()): boolean {
  const session = parseSessionValue(value)
  if (!session) return false
  if (!timingSafeHexEqual(session.signature, sign(session.payload, secret))) return false
  return isLiveSession(session) && !isRevoked(session)
}

function cookieHeader(value: string, maxAgeSeconds: number): string {
  const parts = [
    `${COOKIE_NAME}=${value}`,
    "HttpOnly",
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "SameSite=Lax",
  ]
  if (isPublicMode() || isProduction()) parts.push("Secure")
  return parts.join("; ")
}

export function createSessionCookie(): string {
  const secret = getSessionSecret()
  const now = Date.now()
  const sessionId = randomBytes(SESSION_ID_BYTES).toString("hex")
  const payload = sessionPayload(now + MAX_AGE_S * MS_PER_SECOND, now, sessionId)
  return cookieHeader(`${payload}|${sign(payload, secret)}`, MAX_AGE_S)
}

export function clearSessionCookie(): string {
  return cookieHeader("", 0)
}

function sessionValueFromHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_NAME}=`))
  return match ? match.slice(COOKIE_NAME.length + 1) : null
}

export function verifySessionCookie(cookieHeader: string | null): boolean {
  const value = sessionValueFromHeader(cookieHeader)
  return value ? verifySessionValue(value) : false
}

/** Logout: revoke the caller's session on the server, if it carries a validly signed one. */
export function revokeSessionCookie(cookieHeader: string | null): void {
  const value = sessionValueFromHeader(cookieHeader)
  const session = value ? parseSessionValue(value) : null
  if (
    !(session && timingSafeHexEqual(session.signature, sign(session.payload, getSessionSecret())))
  ) {
    return
  }
  revokeSession(session)
}

export function verifyPassword(password: string): boolean {
  const secret = getPassword()
  // Digests have equal length whatever the input, so timing does not reveal the length.
  const digest = (value: string) => createHmac(HASH, "password").update(value).digest()
  return timingSafeEqual(digest(password), digest(secret))
}

export { COOKIE_NAME }
