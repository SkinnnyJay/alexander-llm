import type { NextRequest } from "next/server"
import { apiServerError } from "@/lib/server/api-error"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { getPorts } from "@/lib/server/ports"

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  try {
    const p = await getPorts()
    const vault = p.vault
    if (!vault.log) {
      return Response.json({ ok: false, error: "Not implemented" }, { status: 501 })
    }
    const commits = await vault.log(200)
    const byDay: Record<string, number> = {}
    for (const c of commits) {
      const d = c.authorDate.slice(0, 10)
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
