import { NextRequest, NextResponse } from "next/server"

const PUBLIC_MODE = process.env.COMP_PUBLIC_MODE === "1"
const COOKIE_NAME = "comp_session"

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/logout", "/api/health"]

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))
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

export function middleware(request: NextRequest) {
  if (!PUBLIC_MODE) return NextResponse.next()
  const { pathname } = request.nextUrl

  if (isStaticAsset(pathname) || isPublicPath(pathname)) {
    return NextResponse.next()
  }

  const cookie = request.cookies.get(COOKIE_NAME)
  if (!cookie?.value) {
    return NextResponse.redirect(new URL("/login", request.url))
  }

  // Cookie format: ok|expires|sig — quick expiry check in edge
  const parts = cookie.value.split("|")
  if (parts.length === 3) {
    const expires = parseInt(parts[1]!, 10)
    if (!Number.isNaN(expires) && Date.now() > expires) {
      return NextResponse.redirect(new URL("/login", request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
}
