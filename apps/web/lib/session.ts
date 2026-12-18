/** Session cookie facts shared by the proxy and the Node routes. */
export const COOKIE_NAME = "comp_session"

const SESSION_OK = "ok"
const SESSION_PARTS = 5

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production"
}

export interface SessionParts {
  payload: string
  signature: string
  expires: number
  issuedAt: number
  sessionId: string
  status: string
}

/** Splits a cookie value `ok|expires|issuedAt|sessionId|sig`; null when it is malformed. */
export function parseSessionValue(value: string): SessionParts | null {
  const parts = value.split("|")
  if (parts.length !== SESSION_PARTS) return null
  const [status, expiresStr, issuedStr, sessionId, signature] = parts
  if (!(status && expiresStr && issuedStr && sessionId && signature)) return null
  return {
    payload: `${status}|${expiresStr}|${issuedStr}|${sessionId}`,
    signature,
    expires: parseInt(expiresStr, 10),
    issuedAt: parseInt(issuedStr, 10),
    sessionId,
    status,
  }
}

/** Call only after the signature has been checked. */
export function isLiveSession({ expires, issuedAt, status }: SessionParts): boolean {
  if (Number.isNaN(expires) || Number.isNaN(issuedAt) || Date.now() > expires) return false
  return status === SESSION_OK
}

export function sessionPayload(expires: number, issuedAt: number, sessionId: string): string {
  return `${SESSION_OK}|${expires}|${issuedAt}|${sessionId}`
}
