import { randomUUID } from "crypto"
import { NextResponse } from "next/server"
import { createLogger } from "@alexander-llm/logging"

const logger = createLogger("web:api")

/** Opaque 5xx — never return exception strings to clients. */
export function apiServerError(
  err: unknown,
  opts?: { requestId?: string; status?: number; publicMessage?: string },
): NextResponse {
  const requestId = opts?.requestId ?? randomUUID()
  logger.error({ err, requestId }, "api error")
  return NextResponse.json(
    {
      ok: false,
      error: opts?.publicMessage ?? "Internal server error",
      requestId,
    },
    { status: opts?.status ?? 500 },
  )
}
