import { NextRequest } from "next/server"
import { randomUUID } from "crypto"
import { searchKnowledge } from "@alexander-llm/application"
import { SearchHttpQuerySchema } from "@alexander-llm/contracts"
import { getPorts } from "@/lib/server/ports"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { apiServerError } from "@/lib/server/api-error"

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  const requestId = randomUUID()
  const q = req.nextUrl.searchParams.get("q") ?? ""
  const parsed = SearchHttpQuerySchema.safeParse({ q })
  if (!parsed.success) {
    return Response.json({ ok: false, issues: parsed.error.flatten(), requestId }, { status: 400 })
  }
  try {
    const p = await getPorts()
    const r = await searchKnowledge(
      {
        requestId,
        requestedAt: new Date().toISOString(),
        actor: "web",
        payload: { query: parsed.data.q },
      },
      { vaultPath: p.vaultPath, retrieval: p.retrieval },
    )
    if (!r.ok) {
      return apiServerError(r.error, { requestId })
    }
    return Response.json({ ok: true, data: r.data, requestId })
  } catch (e) {
    return apiServerError(e, { requestId })
  }
}
