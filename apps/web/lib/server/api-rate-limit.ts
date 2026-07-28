import { NextRequest, NextResponse } from "next/server"
import { isPublicMode } from "./auth"
import { checkRateLimit } from "./rate-limit"

/**
 * Apply rate limiting for public-mode API routes.
 * Returns a 429 response if limit exceeded, or null if allowed.
 */
export function applyRateLimit(req: NextRequest): NextResponse | null {
  if (!isPublicMode()) return null

  const forwarded = req.headers.get("x-forwarded-for")
  const ip = forwarded?.split(",")[0]?.trim() ?? "unknown"
  const result = checkRateLimit(ip)

  if (!result.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded. Try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.ceil(result.resetMs / 1000)),
          "X-RateLimit-Remaining": "0",
        },
      },
    )
  }

  return null
}
