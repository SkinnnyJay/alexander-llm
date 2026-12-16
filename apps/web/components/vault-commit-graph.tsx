"use client"

import type { Branch, Commit } from "commit-graph"
import { CommitGraph } from "commit-graph"
import { useEffect, useState } from "react"
import { MUTED_TEXT } from "@/lib/styles"
import { AMBER } from "@/lib/theme"

const GRAPH_STYLE = {
  commitSpacing: 28,
  branchSpacing: 16,
  branchColors: [AMBER, "#38bdf8", "#a78bfa", "#34d399", "#fb7185"],
  nodeRadius: 3,
}

function useCommitHistory() {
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

  return { commits, branchHeads, currentBranch, err }
}

export function VaultCommitGraph() {
  const { commits, branchHeads, currentBranch, err } = useCommitHistory()

  if (err) return <p className="text-sm text-red-400">{err}</p>
  if (commits.length === 0) {
    return <p className={MUTED_TEXT}>No commits loaded yet.</p>
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950/80 p-2">
      <CommitGraph
        commits={commits}
        branchHeads={branchHeads}
        currentBranch={currentBranch}
        graphStyle={GRAPH_STYLE}
      />
    </div>
  )
}
