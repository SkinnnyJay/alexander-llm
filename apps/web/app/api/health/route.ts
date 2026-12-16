import { existsSync } from "node:fs"
import { resolve } from "node:path"
import { resolveVaultPath } from "@alexander-llm/config"
import { createLogger } from "@alexander-llm/logging"
import { NextResponse } from "next/server"
import { HttpStatus } from "@/lib/http"
import { isPublicMode } from "@/lib/server/auth"

export const runtime = "nodejs"

const logger = createLogger("web:health")

export async function GET() {
  try {
    const vaultPath = resolveVaultPath(process.cwd())
    const vaultExists = existsSync(vaultPath)
    const gitReady = vaultExists && existsSync(resolve(vaultPath, ".git"))
    const ok = vaultExists && gitReady
    const data: Record<string, unknown> = {
      vaultExists,
      gitReady,
      publicMode: isPublicMode(),
    }
    // Never leak filesystem paths in public mode
    if (!isPublicMode()) {
      data.vaultPath = vaultPath
    }
    return NextResponse.json({ ok, data }, { status: ok ? HttpStatus.ok : HttpStatus.unavailable })
  } catch (e) {
    logger.error({ err: e }, "health check failed")
    return NextResponse.json(
      { ok: false, error: "health check failed" },
      { status: HttpStatus.unavailable },
    )
  }
}
