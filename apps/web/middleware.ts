import { type NextRequest, NextResponse } from "next/server"

/**
 * Auth (public mode) + per-request CSP nonce.
 * COMP_PUBLIC_MODE is read at module load (restart required to toggle).
 */
const PUBLIC_MODE = process.env.COMP_PUBLIC_MODE === "1"
const COOKIE_NAME = "comp_session"
const AUTH_PASSWORD = process.env.COMP_WEB_AUTH_PASSWORD ?? ""

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/logout", "/api/health"]

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

function isStaticAsset(pathname: string): boolean {
  return (
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/favicon") ||
    pathname.endsWith(".ico") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".jpg")
  )
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let out = 0
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return out === 0
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message))
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

async function verifySessionValueEdge(value: string, secret: string): Promise<boolean> {
  const parts = value.split("|")
  if (parts.length !== 3) return false
  const [status, expiresStr, sig] = parts
  if (!status || !expiresStr || !sig) return false
  const payload = `${status}|${expiresStr}`
  const expected = await hmacSha256Hex(secret, payload)
  if (!timingSafeEqualStr(sig, expected)) return false
  const expires = parseInt(expiresStr, 10)
  if (Number.isNaN(expires) || Date.now() > expires) return false
  return status === "ok"
}

function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV !== "production"
  // Scripts: nonce + strict-dynamic. Styles keep unsafe-inline (Tailwind).
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ")
}

function nextWithCsp(request: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID())
  const csp = buildCsp(nonce)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)
  const response = NextResponse.next({
    request: { headers: requestHeaders },
  })
  response.headers.set("Content-Security-Policy", csp)
  response.headers.set("X-Content-Type-Options", "nosniff")
  response.headers.set("X-Frame-Options", "DENY")
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
  return response
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isStaticAsset(pathname)) {
    return NextResponse.next()
  }

  if (PUBLIC_MODE && !isPublicPath(pathname)) {
    if (!AUTH_PASSWORD) {
      return NextResponse.json(
        { ok: false, error: "COMP_WEB_AUTH_PASSWORD is required in public mode" },
        { status: 503 },
      )
    }
    const cookie = request.cookies.get(COOKIE_NAME)
    if (!cookie?.value || !(await verifySessionValueEdge(cookie.value, AUTH_PASSWORD))) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 })
      }
      return NextResponse.redirect(new URL("/login", request.url))
    }
  }

  return nextWithCsp(request)
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
}
