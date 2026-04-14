"use client"

import { useEffect, useState } from "react"
import { CommitGraph } from "commit-graph"
import type { Branch, Commit } from "commit-graph"

export function VaultCommitGraph() {
  const [commits, setCommits] = useState<Commit[]>([])
  const [branchHeads, setBranchHeads] = useState<Branch[]>([])
  const [currentBranch, setCurrentBranch] = useState<string>("")
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/vault-commits")
        const json = (await res.json()) as {
          ok: boolean
          data?: { commits: Commit[]; branchHeads: Branch[]; currentBranch: string }
          error?: string
        }
        if (!json.ok) setErr(json.error ?? "Failed to load commits")
        else if (json.data) {
          setCommits(json.data.commits)
          setBranchHeads(json.data.branchHeads)
          setCurrentBranch(json.data.currentBranch)
        }
      } catch (e) {
        setErr(String(e))
      }
    })()
  }, [])

  if (err) return <p className="text-sm text-red-400">{err}</p>
  if (commits.length === 0) {
    return <p className="text-sm text-zinc-500">No commits loaded yet.</p>
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950/80 p-2">
      <CommitGraph
        commits={commits}
        branchHeads={branchHeads}
        currentBranch={currentBranch}
        graphStyle={{
          commitSpacing: 28,
          branchSpacing: 16,
          branchColors: ["#f59e0b", "#38bdf8", "#a78bfa", "#34d399", "#fb7185"],
          nodeRadius: 3,
        }}
      />
    </div>
  )
}
