import { type NextRequest, NextResponse } from "next/server"
import { HttpStatus } from "./lib/http"
import { verifySessionValue } from "./lib/server/auth"
import { COOKIE_NAME, isProduction } from "./lib/session"

/**
 * Auth (public mode) + per-request CSP nonce. Runs on the Node.js runtime, so it can
 * check sessions against the server-side revocation list.
 * COMP_PUBLIC_MODE is read at module load (restart required to toggle).
 */
const PUBLIC_MODE = process.env.COMP_PUBLIC_MODE === "1"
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

function buildCsp(nonce: string): string {
  const isDev = !isProduction()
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

/** The response that refuses a request, or null when it is authenticated. */
function refuseUnauthenticated(request: NextRequest): NextResponse | null {
  if (!AUTH_PASSWORD) {
    return NextResponse.json(
      { ok: false, error: "COMP_WEB_AUTH_PASSWORD is required in public mode" },
      { status: HttpStatus.unavailable },
    )
  }
  let live = false
  try {
    const cookie = request.cookies.get(COOKIE_NAME)
    live = Boolean(cookie?.value && verifySessionValue(cookie.value))
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Session secret is invalid" },
      { status: HttpStatus.unavailable },
    )
  }
  if (live) return null
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: HttpStatus.unauthorized },
    )
  }
  return NextResponse.redirect(new URL("/login", request.url))
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isStaticAsset(pathname)) {
    return NextResponse.next()
  }

  if (PUBLIC_MODE && !isPublicPath(pathname)) {
    const refusal = refuseUnauthenticated(request)
    if (refusal) return refusal
  }

  return nextWithCsp(request)
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
}
