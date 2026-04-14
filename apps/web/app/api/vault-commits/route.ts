import simpleGit from "simple-git"
import { getPorts } from "@/lib/server/ports"
import type { Branch, Commit } from "commit-graph"

function parseLogBlocks(raw: string): Commit[] {
  const commits: Commit[] = []
  const lines = raw.split("\n")
  let i = 0
  while (i < lines.length) {
    if (lines[i] !== "COMMIT") {
      i += 1
      continue
    }
    i += 1
    const hash = lines[i++]?.trim()
    const parentsLine = lines[i++]?.trim() ?? ""
    const message = lines[i++] ?? ""
    const authorName = lines[i++]?.trim() ?? ""
    const authorDate = lines[i++]?.trim() ?? ""
    if (!hash) continue
    const parentShas = parentsLine ? parentsLine.split(/\s+/).filter(Boolean) : []
    commits.push({
      sha: hash,
      commit: {
        author: { name: authorName, date: authorDate },
        message,
      },
      parents: parentShas.map((sha) => ({ sha })),
    })
  }
  return commits
}

export async function GET() {
  try {
    const p = await getPorts()
    const git = simpleGit(p.vaultPath)
    const raw = await git.raw([
      "log",
      "--max-count=80",
      "--date=iso-strict",
      "--pretty=format:COMMIT%n%H%n%P%n%s%n%an%n%ai",
      "HEAD",
    ])
    const commits = parseLogBlocks(raw)
    const br = await git.branchLocal()
    const branchHeads: Branch[] = br.all.map((name) => ({
      name,
      commit: { sha: br.branches[name]?.commit ?? "" },
    }))
    return Response.json({
      ok: true,
      data: { commits, branchHeads, currentBranch: br.current },
    })
  } catch (e) {
    return Response.json({ ok: false, error: String(e) }, { status: 500 })
  }
}
