import type { Branch, Commit } from "commit-graph"
import type { NextRequest } from "next/server"
import { HttpStatus } from "@/lib/http"
import { apiServerError } from "@/lib/server/api-error"
import { applyRateLimit } from "@/lib/server/api-rate-limit"
import { getPorts } from "@/lib/server/ports"

const COMMIT_LIMIT = 80

export async function GET(req: NextRequest) {
  const limited = applyRateLimit(req)
  if (limited) return limited

  try {
    const p = await getPorts()
    const vault = p.vault
    if (!vault.log || !vault.branchList) {
      return Response.json(
        { ok: false, error: "Not implemented" },
        { status: HttpStatus.notImplemented },
      )
    }
    const vaultCommits = await vault.log(COMMIT_LIMIT)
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
    return apiServerError(e)
  }
}
