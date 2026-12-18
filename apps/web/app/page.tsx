"use client"

import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import { EmptyVault } from "@/components/dashboard/empty-vault"
import { Panel } from "@/components/dashboard/panel"
import { SearchPanel } from "@/components/dashboard/search-panel"
import { SiteNav } from "@/components/site-nav"
import { VaultActivityCalendar } from "@/components/vault-activity-calendar"
import { HISTORY_DAYS, VaultActivityChart } from "@/components/vault-activity-chart"
import { MUTED_TEXT } from "@/lib/styles"

const VaultCommitGraph = dynamic(
  () => import("@/components/vault-commit-graph").then((m) => m.VaultCommitGraph),
  { ssr: false, loading: () => <p className={MUTED_TEXT}>Loading commit graph…</p> },
)

type Day = { date: string; count: number }

function useGitActivity(): Day[] {
  const [series, setSeries] = useState<Day[]>([])

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/git-activity")
        const json = (await res.json()) as { ok: boolean; data?: { series: Day[] } }
        if (json.ok && json.data) setSeries(json.data.series)
      } catch {
        // The dashboard shows its empty state when there is no activity data.
      }
    })()
  }, [])

  return series
}

export default function Dashboard() {
  const series = useGitActivity()

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-8">
      <header className="max-w-5xl mx-auto mb-10 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Compendium</h1>
          <p className="text-zinc-400 text-sm mt-1">
            Search the wiki and see git activity for the vault at{" "}
            <code className="text-amber-200/90">VAULT_PATH</code>. Ingest and compile run from the
            CLI. This page only reads the vault.
          </p>
        </div>
        <SiteNav current="dashboard" />
      </header>

      <main className="max-w-5xl mx-auto flex flex-col gap-10">
        {series.length === 0 && <EmptyVault />}

        <Panel
          title="Commits per day (chart)"
          caption={<>Last {Math.min(HISTORY_DAYS, series.length)} days with data (Recharts).</>}
        >
          <VaultActivityChart series={series} />
        </Panel>

        <Panel
          title="Activity calendar"
          caption="Local git log aggregated by day (react-activity-calendar)."
        >
          <VaultActivityCalendar series={series} />
        </Panel>

        <Panel title="Commit graph" caption="DAG from vault git log (commit-graph).">
          <VaultCommitGraph />
        </Panel>

        <SearchPanel />
      </main>
    </div>
  )
}
