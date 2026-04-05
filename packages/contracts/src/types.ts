import type { AppError } from "@alexander-llm/errors"

export type ServiceOutput<T> =
  | {
      ok: true
      data: T
      requestId: string
      respondedAt: string
      durationMs: number
    }
  | {
      ok: false
      error: AppError
      requestId: string
      respondedAt: string
      durationMs: number
    }
