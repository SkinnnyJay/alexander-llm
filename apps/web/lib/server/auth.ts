import { createHmac, timingSafeEqual } from "node:crypto"
import {
  COOKIE_NAME,
  isLiveSession,
  isProduction,
  parseSessionValue,
  sessionPayload,
} from "../session"

const SECONDS_PER_DAY = 86_400
const SESSION_DAYS = 7
const MAX_AGE_S = SECONDS_PER_DAY * SESSION_DAYS
const MS_PER_SECOND = 1000

function getSecret(): string {
  const pw = process.env.COMP_WEB_AUTH_PASSWORD
  if (!pw) throw new Error("COMP_WEB_AUTH_PASSWORD not set")
  return pw
}

export function isPublicMode(): boolean {
  return process.env.COMP_PUBLIC_MODE === "1"
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex")
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"))
  } catch {
    return false
  }
}

/** Verify raw cookie value `ok|expires|sig` (no Cookie header prefix). */
export function verifySessionValue(value: string, secret = getSecret()): boolean {
  const session = parseSessionValue(value)
  if (!session) return false
  if (!timingSafeHexEqual(session.signature, sign(session.payload, secret))) return false
  return isLiveSession(session)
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
  const secret = getSecret()
  const payload = sessionPayload(Date.now() + MAX_AGE_S * MS_PER_SECOND)
  return cookieHeader(`${payload}|${sign(payload, secret)}`, MAX_AGE_S)
}

export function clearSessionCookie(): string {
  return cookieHeader("", 0)
}

export function verifySessionCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_NAME}=`))
  if (!match) return false
  const value = match.slice(COOKIE_NAME.length + 1)
  return verifySessionValue(value)
}

export function verifyPassword(password: string): boolean {
  const secret = getSecret()
  if (password.length !== secret.length) return false
  return timingSafeEqual(Buffer.from(password), Buffer.from(secret))
}

export { COOKIE_NAME }
