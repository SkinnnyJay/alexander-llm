import { NextRequest, NextResponse } from "next/server"
import { verifyPassword, createSessionCookie } from "@/lib/server/auth"
import { applyRateLimit } from "@/lib/server/api-rate-limit"

export async function POST(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  try {
    const body = await req.json()
    const password = typeof body?.password === "string" ? body.password : ""

    if (!password || !verifyPassword(password)) {
      return NextResponse.json({ ok: false, error: "Invalid password" }, { status: 401 })
    }

    const res = NextResponse.json({ ok: true })
    res.headers.set("Set-Cookie", createSessionCookie())
    return res
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 })
  }
}
