import { type NextRequest, NextResponse } from "next/server"
import { HttpStatus } from "@/lib/http"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { createSessionCookie, verifyPassword } from "@/lib/server/auth"

export async function POST(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  try {
    const body = await req.json()
    const password = typeof body?.password === "string" ? body.password : ""

    if (!password || !verifyPassword(password)) {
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
