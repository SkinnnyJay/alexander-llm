import { VaultFileHttpQuerySchema } from "@alexander-llm/contracts"
import type { NextRequest } from "next/server"
import { HttpStatus } from "@/lib/http"
import { apiServerError } from "@/lib/server/api-error"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { getPorts } from "@/lib/server/ports"
import {
  assertSafeVaultMarkdownRel,
  FILE_NOT_FOUND,
  readVaultMarkdownFile,
} from "@/lib/server/vault-fs"

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  const pathParam = req.nextUrl.searchParams.get("path") ?? ""
  const parsed = VaultFileHttpQuerySchema.safeParse({ path: pathParam })
  if (!parsed.success) {
    return Response.json(
      { ok: false, issues: parsed.error.flatten() },
      { status: HttpStatus.badRequest },
    )
  }
  let safeRel: string
  try {
    safeRel = assertSafeVaultMarkdownRel(parsed.data.path)
  } catch {
    return Response.json({ ok: false, error: "Invalid path" }, { status: HttpStatus.badRequest })
  }
  try {
    const p = await getPorts()
    const content = readVaultMarkdownFile(p.vaultPath, safeRel)
    return Response.json({ ok: true, data: { path: safeRel, content } })
  } catch (e) {
    const msg = String(e)
    if (msg.includes(FILE_NOT_FOUND)) {
      return Response.json({ ok: false, error: FILE_NOT_FOUND }, { status: HttpStatus.notFound })
    }
    return apiServerError(e)
  }
}
