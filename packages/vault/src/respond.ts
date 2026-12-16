import { errorResponse, okResponse } from "@alexander-llm/application"
import type { AppError } from "@alexander-llm/errors"

/** Vault operations report no duration on the wire. */
export function ok<T>(input: { requestId: string }, data: T) {
  return { ...okResponse(input, Date.now(), data), durationMs: 0 }
}

export function fail(input: { requestId: string }, error: AppError) {
  return { ...errorResponse(input, Date.now(), error), durationMs: 0 }
}
