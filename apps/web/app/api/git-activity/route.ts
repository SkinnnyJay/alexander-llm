import type { NextRequest } from "next/server"
import { HttpStatus } from "@/lib/http"
import { apiServerError } from "@/lib/server/api-error"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { getPorts } from "@/lib/server/ports"

const COMMIT_LIMIT = 200
const ISO_DATE_CHARS = 10

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  try {
    const p = await getPorts()
    const vault = p.vault
    if (!vault.log) {
      return Response.json(
        { ok: false, error: "Not implemented" },
        { status: HttpStatus.notImplemented },
      )
    }
    const commits = await vault.log(COMMIT_LIMIT)
    const byDay: Record<string, number> = {}
    for (const c of commits) {
      const d = c.authorDate.slice(0, ISO_DATE_CHARS)
      byDay[d] = (byDay[d] ?? 0) + 1
    }
    const series = Object.entries(byDay)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }))
    return Response.json({ ok: true, data: { series } })
  } catch (e) {
    return apiServerError(e)
  }
}
