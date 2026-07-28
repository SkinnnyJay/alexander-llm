import { NextRequest } from "next/server"
import { listVaultMarkdownRelPaths } from "@/lib/server/vault-fs"
import { getPorts } from "@/lib/server/ports"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { apiServerError } from "@/lib/server/api-error"

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  try {
    const p = await getPorts()
    const paths = listVaultMarkdownRelPaths(p.vaultPath)
    return Response.json({ ok: true, data: { paths } })
  } catch (e) {
    return apiServerError(e)
  }
}
