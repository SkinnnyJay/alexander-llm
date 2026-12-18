import { type NextRequest, NextResponse } from "next/server"
import { HttpStatus } from "@/lib/http"
import { applyRateLimit, loginAttemptKey } from "@/lib/server/api-rate-limit"
import { createSessionCookie, isPublicMode, verifyPassword } from "@/lib/server/auth"
import { loginLockoutMs, recordLoginFailure } from "@/lib/server/login-throttle"

const MS_PER_SECOND = 1000

export async function POST(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  const attempt = loginAttemptKey(req)
  const lockedMs = isPublicMode() ? loginLockoutMs(attempt) : 0
  if (lockedMs > 0) {
    return NextResponse.json(
      { ok: false, error: "Too many failed logins. Try again later." },
      {
        status: HttpStatus.tooManyRequests,
        headers: { "Retry-After": String(Math.ceil(lockedMs / MS_PER_SECOND)) },
      },
    )
  }

  try {
    const body = await req.json()
    const password = typeof body?.password === "string" ? body.password : ""

    if (!password || !verifyPassword(password)) {
      recordLoginFailure(attempt)
      return NextResponse.json(
        { ok: false, error: "Invalid password" },
        { status: HttpStatus.unauthorized },
      )
    }

    const res = NextResponse.json({ ok: true })
    res.headers.set("Set-Cookie", createSessionCookie())
    return res
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request" },
      { status: HttpStatus.badRequest },
    )
  }
}
