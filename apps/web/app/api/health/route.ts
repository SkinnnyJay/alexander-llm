import { NextResponse } from "next/server"
import { existsSync } from "fs"
import { resolve } from "path"
import { resolveVaultPath } from "@alexander-llm/config"
import { createLogger } from "@alexander-llm/logging"

export const runtime = "nodejs"

const logger = createLogger("web:health")

export async function GET() {
  try {
    const vaultPath = resolveVaultPath(process.cwd())
    const vaultExists = existsSync(vaultPath)
    const gitReady = vaultExists && existsSync(resolve(vaultPath, ".git"))
    const ok = vaultExists && gitReady
    return NextResponse.json(
      {
        ok,
        data: {
          vaultPath,
          vaultExists,
          gitReady,
        },
      },
      { status: ok ? 200 : 503 },
    )
  } catch (e) {
    logger.error({ err: e }, "health check failed")
    return NextResponse.json(
      { ok: false, error: "health check failed" },
      { status: 503 },
    )
  }
}
