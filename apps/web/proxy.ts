import { existsSync } from "node:fs"
import { resolve, sep } from "node:path"
import { type NextRequest, NextResponse } from "next/server"
import { HttpStatus } from "./lib/http"
import { MIN_PUBLIC_PASSWORD_CHARS, verifySessionValue } from "./lib/server/auth"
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

const PUBLIC_DIR = resolve(process.cwd(), "public")

/** Build output, the favicon, or a file that really sits in `public/`; never just a file extension. */
function isStaticAsset(pathname: string): boolean {
  if (pathname.startsWith("/_next/") || pathname === "/favicon.ico") return true
  let file = ""
  try {
    file = resolve(PUBLIC_DIR, `.${decodeURIComponent(pathname)}`)
  } catch {
    return false
  }
  return file.startsWith(`${PUBLIC_DIR}${sep}`) && existsSync(file)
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

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"])
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])

function hostname(host: string): string {
  return host.startsWith("[") ? host.slice(0, host.indexOf("]") + 1) : (host.split(":")[0] ?? host)
}

/**
 * Local mode has no login, so the browser is the only gate: refuse a Host that is not this
 * machine (DNS rebinding points a hostile name at 127.0.0.1) and a request whose Origin is
 * another site when it changes state or carries the session cookie.
 */
function refuseForeignRequest(request: NextRequest): NextResponse | null {
  const host = (request.headers.get("host") ?? "").toLowerCase()
  const refusal = (error: string) =>
    NextResponse.json({ ok: false, error }, { status: HttpStatus.forbidden })
  if (!LOCAL_HOSTNAMES.has(hostname(host))) return refusal("Host not allowed")
  const origin = request.headers.get("origin")
  const credentialed = !SAFE_METHODS.has(request.method) || request.cookies.has(COOKIE_NAME)
  if (origin && credentialed) {
    let originHost = ""
    try {
      originHost = new URL(origin).host.toLowerCase()
    } catch {
      /* an unparseable Origin never matches */
    }
    if (originHost !== host) return refusal("Cross-origin request refused")
  }
  return null
}

/** The response that refuses a request, or null when it is authenticated. */
function refuseUnauthenticated(request: NextRequest): NextResponse | null {
  if (!AUTH_PASSWORD) {
    return NextResponse.json(
      { ok: false, error: "COMP_WEB_AUTH_PASSWORD is required in public mode" },
      { status: HttpStatus.unavailable },
    )
  }
  if (AUTH_PASSWORD.length < MIN_PUBLIC_PASSWORD_CHARS) {
    return NextResponse.json(
      {
        ok: false,
        error: `COMP_WEB_AUTH_PASSWORD must be at least ${MIN_PUBLIC_PASSWORD_CHARS} characters in public mode`,
      },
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

  if (!PUBLIC_MODE) {
    const refusal = refuseForeignRequest(request)
    if (refusal) return refusal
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
