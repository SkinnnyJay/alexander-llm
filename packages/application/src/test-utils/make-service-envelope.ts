import { randomUUID } from "node:crypto"

/**
 * Wraps data in a minimal success ServiceOutput envelope for use in test mocks.
 */
export function makeOkEnvelope<T>(data: T): {
  ok: true
  data: T
  requestId: string
  respondedAt: string
  durationMs: number
} {
  return {
    ok: true,
    data,
    requestId: randomUUID(),
    respondedAt: new Date().toISOString(),
    durationMs: 1,
  }
}

/**
 * Wraps an error in a minimal failure ServiceOutput envelope for use in test mocks.
 */
export function makeErrEnvelope(error: { code: string; kind: string; message: string }): {
  ok: false
  error: { code: string; kind: string; message: string }
  requestId: string
  respondedAt: string
  durationMs: number
} {
  return {
    ok: false,
    error,
    requestId: randomUUID(),
    respondedAt: new Date().toISOString(),
    durationMs: 1,
  }
}
