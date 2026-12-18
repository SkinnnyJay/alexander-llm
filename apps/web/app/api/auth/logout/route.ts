import { type NextRequest, NextResponse } from "next/server"
import { clearSessionCookie, revokeSessionCookie } from "@/lib/server/auth"

export async function POST(req: NextRequest) {
  try {
    revokeSessionCookie(req.headers.get("cookie"))
  } catch {
    /* no usable secret or data directory: still clear the cookie */
  }
  const res = NextResponse.json({ ok: true })
  res.headers.set("Set-Cookie", clearSessionCookie())
  return res
}
