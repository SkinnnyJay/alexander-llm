import type { AppError } from "@alexander-llm/errors"

interface Request {
  requestId: string
}

export interface ResponseMeta {
  requestId: string
  respondedAt: string
  durationMs: number
}

function responseMeta(request: Request, startedAt: number): ResponseMeta {
  return {
    requestId: request.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  }
}

export function okResponse<T>(
  request: Request,
  startedAt: number,
  data: T,
): { ok: true; data: T } & ResponseMeta {
  return { ok: true, data, ...responseMeta(request, startedAt) }
}

export function errorResponse(
  request: Request,
  startedAt: number,
  error: AppError,
): { ok: false; error: AppError } & ResponseMeta {
  return { ok: false, error, ...responseMeta(request, startedAt) }
}
