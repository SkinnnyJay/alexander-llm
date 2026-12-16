import { type NextRequest, NextResponse } from "next/server"
import { HttpStatus } from "../http"
import { COOKIE_NAME } from "../session"
import { isPublicMode } from "./auth"
import { checkRateLimit } from "./rate-limit"

const SESSION_KEY_CHARS = 24
const MS_PER_SECOND = 1000

/**
 * Client key for rate limiting.
 * Only trust X-Forwarded-For when COMP_TRUST_PROXY=1 (behind a stripping reverse proxy).
 * Otherwise bucket by session cookie prefix or a shared "anon" key — never spoofable XFF.
 */
export function clientRateLimitKey(req: NextRequest): string {
  if (process.env.COMP_TRUST_PROXY === "1") {
    const forwarded = req.headers.get("x-forwarded-for")
    const ip = forwarded?.split(",")[0]?.trim()
    if (ip) return `ip:${ip}`
  }
  const session = req.cookies.get(COOKIE_NAME)?.value
  if (session) return `s:${session.slice(0, SESSION_KEY_CHARS)}`
  return "anon"
}

/**
 * Apply rate limiting for public-mode API routes.
 * Returns a 429 response if limit exceeded, or null if allowed.
 */
export function applyRateLimit(req: NextRequest): NextResponse | null {
  if (!isPublicMode()) return null

  const result = checkRateLimit(clientRateLimitKey(req))

  if (!result.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded. Try again later." },
      {
        status: HttpStatus.tooManyRequests,
        headers: {
          "Retry-After": String(Math.ceil(result.resetMs / MS_PER_SECOND)),
          "X-RateLimit-Remaining": "0",
        },
      },
    )
  }

  return null
}
