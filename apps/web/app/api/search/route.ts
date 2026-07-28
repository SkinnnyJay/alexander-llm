import { NextRequest } from "next/server"
import { randomUUID } from "crypto"
import { searchKnowledge } from "@alexander-llm/application"
import { SearchHttpQuerySchema } from "@alexander-llm/contracts"
import { getPorts } from "@/lib/server/ports"
import { applyRateLimit } from "@/lib/server/api-rate-limit"

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  const q = req.nextUrl.searchParams.get("q") ?? ""
  const parsed = SearchHttpQuerySchema.safeParse({ q })
  if (!parsed.success) {
    return Response.json({ ok: false, issues: parsed.error.flatten() }, { status: 400 })
  }
  try {
    const p = await getPorts()
    const r = await searchKnowledge(
      {
        requestId: randomUUID(),
        requestedAt: new Date().toISOString(),
        actor: "web",
        payload: { query: parsed.data.q },
      },
      { vaultPath: p.vaultPath },
    )
    if (!r.ok) {
      return Response.json({ ok: false, error: r.error.message }, { status: 500 })
    }
    return Response.json({ ok: true, data: r.data })
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 })
  }
}
