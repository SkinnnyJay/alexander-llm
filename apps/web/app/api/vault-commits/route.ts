import { getPorts } from "@/lib/server/ports"
import type { Branch, Commit } from "commit-graph"

export async function GET() {
  try {
    const p = await getPorts()
    const vault = p.vault
    if (!vault.log || !vault.branchList) {
      return Response.json({ ok: false, error: "Vault does not support log/branchList" }, { status: 501 })
    }
    const vaultCommits = await vault.log(80)
    const commits: Commit[] = vaultCommits.map((c) => ({
      sha: c.sha,
      commit: {
        author: { name: c.authorName, date: c.authorDate },
        message: c.message,
      },
      parents: c.parentShas.map((sha) => ({ sha })),
    }))

    const bl = await vault.branchList()
    const branchHeads: Branch[] = bl.branches.map((b) => ({
      name: b.name,
      commit: { sha: b.commitSha },
    }))

    return Response.json({
      ok: true,
      data: { commits, branchHeads, currentBranch: bl.current },
    })
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 })
  }
}
