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

export function createSessionCookie(): string {
  const secret = getSecret()
  const expires = Date.now() + MAX_AGE_S * 1000
  const payload = `ok|${expires}`
  const sig = sign(payload, secret)
  const value = `${payload}|${sig}`
  return `${COOKIE_NAME}=${value}; HttpOnly; Path=/; Max-Age=${MAX_AGE_S}; SameSite=Lax`
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`
}

export function verifySessionCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false
  const secret = getSecret()
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE_NAME}=`))
  if (!match) return false
  const value = match.slice(COOKIE_NAME.length + 1)
  const parts = value.split("|")
  if (parts.length !== 3) return false
  const [status, expiresStr, sig] = parts
  const payload = `${status}|${expiresStr}`
  const expected = sign(payload, secret)
  if (sig!.length !== expected.length) return false
  const valid = timingSafeEqual(Buffer.from(sig!), Buffer.from(expected))
  if (!valid) return false
  const expires = parseInt(expiresStr!, 10)
  if (Number.isNaN(expires) || Date.now() > expires) return false
  return status === "ok"
}

export function verifyPassword(password: string): boolean {
  const secret = getSecret()
  if (password.length !== secret.length) return false
  return timingSafeEqual(Buffer.from(password), Buffer.from(secret))
}

export { COOKIE_NAME }
