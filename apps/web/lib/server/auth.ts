import { createHmac, timingSafeEqual } from "crypto"

const COOKIE_NAME = "comp_session"
const MAX_AGE_S = 60 * 60 * 24 * 7 // 7 days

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
  const parts = value.split("|")
  if (parts.length !== 3) return false
  const [status, expiresStr, sig] = parts
  if (!status || !expiresStr || !sig) return false
  const payload = `${status}|${expiresStr}`
  const expected = sign(payload, secret)
  if (!timingSafeHexEqual(sig, expected)) return false
  const expires = parseInt(expiresStr, 10)
  if (Number.isNaN(expires) || Date.now() > expires) return false
  return status === "ok"
}

export function createSessionCookie(): string {
  const secret = getSecret()
  const expires = Date.now() + MAX_AGE_S * 1000
  const payload = `ok|${expires}`
  const sig = sign(payload, secret)
  const value = `${payload}|${sig}`
  const secure = isPublicMode() || process.env.NODE_ENV === "production"
  const parts = [
    `${COOKIE_NAME}=${value}`,
    "HttpOnly",
    "Path=/",
    `Max-Age=${MAX_AGE_S}`,
    "SameSite=Lax",
  ]
  if (secure) parts.push("Secure")
  return parts.join("; ")
}

export function clearSessionCookie(): string {
  const secure = isPublicMode() || process.env.NODE_ENV === "production"
  const parts = [`${COOKIE_NAME}=`, "HttpOnly", "Path=/", "Max-Age=0", "SameSite=Lax"]
  if (secure) parts.push("Secure")
  return parts.join("; ")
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
