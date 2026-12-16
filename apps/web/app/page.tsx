"use client"

import dynamic from "next/dynamic"
import { useCallback, useEffect, useState } from "react"
import { SiteNav } from "@/components/site-nav"
import { VaultActivityCalendar } from "@/components/vault-activity-calendar"
import { VaultActivityChart } from "@/components/vault-activity-chart"

const VaultCommitGraph = dynamic(
  () => import("@/components/vault-commit-graph").then((m) => m.VaultCommitGraph),
  { ssr: false, loading: () => <p className="text-sm text-zinc-500">Loading commit graph…</p> },
)

type Hit = { vaultPath: string; title: string; snippet: string }
type Day = { date: string; count: number }

export default function Dashboard() {
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<Hit[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)
  const [series, setSeries] = useState<Day[]>([])

  const runSearch = useCallback(async () => {
    if (!query.trim()) return
    setLoading(true)
    setErr(null)
    setSearched(false)
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`)
      const json = (await res.json()) as { ok: boolean; data?: { hits: Hit[] }; error?: string }
      if (!json.ok) setErr(json.error ?? "Search failed")
      else {
        setHits(json.data?.hits ?? [])
        setSearched(true)
      }
    } catch (e) {
      setErr(String(e))
    } finally {
      setLoading(false)
    }
  }, [query])

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/git-activity")
        const json = (await res.json()) as { ok: boolean; data?: { series: Day[] } }
        if (json.ok && json.data) setSeries(json.data.series)
      } catch {
        /* ignore */
      }
    })()
  }, [])

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-8">
      <header className="max-w-5xl mx-auto mb-10 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Compendium</h1>
          <p className="text-zinc-400 text-sm mt-1">
            Compile your knowledge — search the wiki and inspect git activity on{" "}
            <code className="text-amber-200/90">VAULT_PATH</code>. Ingest and compile run from the
            CLI; this UI observes the vault.
          </p>
        </div>
        <SiteNav current="dashboard" />
      </header>

      <main className="max-w-5xl mx-auto flex flex-col gap-10">
        {series.length === 0 && (
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-center">
            <h2 className="text-base font-semibold text-zinc-200 mb-2">Your vault is empty</h2>
            <p className="text-sm text-zinc-400 mb-5">
              Pipeline: ingest → compile → search. Without API keys, compile is a raw passthrough
              into <code className="text-amber-200/80">wiki/</code>.
            </p>
            <div className="flex flex-col gap-2 items-center text-sm font-mono">
              <code className="rounded bg-zinc-800 px-3 py-1.5 text-amber-200/90">
                pnpm compendium onboard
              </code>
              <code className="rounded bg-zinc-800 px-3 py-1.5 text-amber-200/90">
                pnpm compendium ingest file ./README.md
              </code>
              <code className="rounded bg-zinc-800 px-3 py-1.5 text-amber-200/90">
                pnpm compendium compile &lt;sourceId&gt;
              </code>
              <code className="rounded bg-zinc-800 px-3 py-1.5 text-amber-200/90">
                pnpm compendium search knowledge
              </code>
            </div>
          </section>
        )}

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h2 className="text-sm font-medium text-zinc-300 mb-3">Commits per day (chart)</h2>
          <VaultActivityChart series={series} />
          <p className="text-xs text-zinc-500 mt-2">
            Last {Math.min(28, series.length)} days with data (Recharts).
          </p>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h2 className="text-sm font-medium text-zinc-300 mb-3">Activity calendar</h2>
          <VaultActivityCalendar series={series} />
          <p className="text-xs text-zinc-500 mt-2">
            Local git log aggregated by day (react-activity-calendar).
          </p>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h2 className="text-sm font-medium text-zinc-300 mb-3">Commit graph</h2>
          <VaultCommitGraph />
          <p className="text-xs text-zinc-500 mt-2">DAG from vault git log (commit-graph).</p>
        </section>

        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
          <h2 className="text-sm font-medium text-zinc-300 mb-3">Search wiki</h2>
          <div className="flex gap-2" role="search">
            <input
              className="flex-1 rounded-lg bg-zinc-950 border border-zinc-700 px-3 py-2 text-sm"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Substring query…"
              onKeyDown={(e) => e.key === "Enter" && void runSearch()}
              aria-label="Search wiki pages"
            />
            <button
              type="button"
              onClick={() => void runSearch()}
              disabled={loading}
              className="rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-sm font-medium disabled:opacity-50"
              aria-label="Run search"
            >
              {loading ? "…" : "Search"}
            </button>
          </div>
          {err && <p className="text-red-400 text-sm mt-2">{err}</p>}
          {searched && hits.length === 0 && !err && (
            <p className="text-sm text-zinc-500 mt-3">No results for &ldquo;{query}&rdquo;</p>
          )}
          <ul className="mt-4 space-y-3" aria-label="Search results">
            {hits.map((h) => (
              <li key={h.vaultPath} className="text-sm border-b border-zinc-800 pb-3">
                <div className="font-medium text-zinc-200">{h.title}</div>
                <div className="text-xs text-zinc-500 font-mono">{h.vaultPath}</div>
                <div className="text-zinc-400 mt-1">{h.snippet}</div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  )
}
