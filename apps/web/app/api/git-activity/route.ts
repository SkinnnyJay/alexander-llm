import simpleGit from "simple-git"
import { getPorts } from "@/lib/server/ports"

export async function GET() {
  try {
    const p = await getPorts()
    const git = simpleGit(p.vaultPath)
    const log = await git.log({ maxCount: 200 })
    const byDay: Record<string, number> = {}
    for (const c of log.all) {
      const d = c.date.slice(0, 10)
      byDay[d] = (byDay[d] ?? 0) + 1
    }
    const series = Object.entries(byDay)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }))
    return Response.json({ ok: true, data: { series } })
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 })
  }
}
