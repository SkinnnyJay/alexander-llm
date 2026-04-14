import { listVaultMarkdownRelPaths } from "@/lib/server/vault-fs"
import { getPorts } from "@/lib/server/ports"

export async function GET() {
  try {
    const p = await getPorts()
    const paths = listVaultMarkdownRelPaths(p.vaultPath)
    return Response.json({ ok: true, data: { paths } })
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 })
  }
}
