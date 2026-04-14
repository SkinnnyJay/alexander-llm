import { NextRequest } from "next/server"
import { VaultFileHttpQuerySchema } from "@alexander-llm/contracts"
import { assertSafeVaultMarkdownRel, readVaultMarkdownFile } from "@/lib/server/vault-fs"
import { getPorts } from "@/lib/server/ports"

export async function GET(req: NextRequest) {
  const pathParam = req.nextUrl.searchParams.get("path") ?? ""
  const parsed = VaultFileHttpQuerySchema.safeParse({ path: pathParam })
  if (!parsed.success) {
    return Response.json({ ok: false, issues: parsed.error.flatten() }, { status: 400 })
  }
  let safeRel: string
  try {
    safeRel = assertSafeVaultMarkdownRel(parsed.data.path)
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 400 })
  }
  try {
    const p = await getPorts()
    const content = readVaultMarkdownFile(p.vaultPath, safeRel)
    return Response.json({ ok: true, data: { path: safeRel, content } })
  } catch (e) {
    const msg = String(e)
    if (msg.includes("File not found")) {
      return Response.json({ ok: false, error: msg }, { status: 404 })
    }
    return Response.json({ ok: false, error: msg }, { status: 500 })
  }
}
