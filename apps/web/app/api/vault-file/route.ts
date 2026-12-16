import { VaultFileHttpQuerySchema } from "@alexander-llm/contracts"
import type { NextRequest } from "next/server"
import { apiServerError } from "@/lib/server/api-error"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { getPorts } from "@/lib/server/ports"
import { assertSafeVaultMarkdownRel, readVaultMarkdownFile } from "@/lib/server/vault-fs"

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  const pathParam = req.nextUrl.searchParams.get("path") ?? ""
  const parsed = VaultFileHttpQuerySchema.safeParse({ path: pathParam })
  if (!parsed.success) {
    return Response.json({ ok: false, issues: parsed.error.flatten() }, { status: 400 })
  }
  let safeRel: string
  try {
    safeRel = assertSafeVaultMarkdownRel(parsed.data.path)
  } catch {
    return Response.json({ ok: false, error: "Invalid path" }, { status: 400 })
  }
  try {
    const p = await getPorts()
    const content = readVaultMarkdownFile(p.vaultPath, safeRel)
    return Response.json({ ok: true, data: { path: safeRel, content } })
  } catch (e) {
    const msg = String(e)
    if (msg.includes("File not found")) {
      return Response.json({ ok: false, error: "File not found" }, { status: 404 })
    }
    return apiServerError(e)
  }
}
