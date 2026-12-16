/** Session cookie facts shared by the Node routes and the edge middleware. */
export const COOKIE_NAME = "comp_session"

const SESSION_OK = "ok"
const SESSION_PARTS = 3

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production"
}

export interface SessionParts {
  payload: string
  signature: string
  expires: number
  status: string
}

/** Splits a cookie value `ok|expires|sig`; null when it is malformed. */
export function parseSessionValue(value: string): SessionParts | null {
  const parts = value.split("|")
  if (parts.length !== SESSION_PARTS) return null
  const [status, expiresStr, signature] = parts
  if (!(status && expiresStr && signature)) return null
  const expires = parseInt(expiresStr, 10)
  return { payload: `${status}|${expiresStr}`, signature, expires, status }
}

/** Call only after the signature has been checked. */
export function isLiveSession({ expires, status }: SessionParts): boolean {
  if (Number.isNaN(expires) || Date.now() > expires) return false
  return status === SESSION_OK
}

export function sessionPayload(expires: number): string {
  return `${SESSION_OK}|${expires}`
}
