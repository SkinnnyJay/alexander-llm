"use client"

import dynamic from "next/dynamic"
import { ActivityError } from "@/components/dashboard/activity-error"
import { EmptyVault } from "@/components/dashboard/empty-vault"
import { Panel } from "@/components/dashboard/panel"
import { SearchPanel } from "@/components/dashboard/search-panel"
import { ActivityStatus, type Day, useGitActivity } from "@/components/dashboard/use-git-activity"
import { SiteNav } from "@/components/site-nav"
import { VaultActivityCalendar } from "@/components/vault-activity-calendar"
import { HISTORY_DAYS, VaultActivityChart } from "@/components/vault-activity-chart"
import { MUTED_TEXT } from "@/lib/styles"

const VaultCommitGraph = dynamic(
  () => import("@/components/vault-commit-graph").then((m) => m.VaultCommitGraph),
  { ssr: false, loading: () => <p className={MUTED_TEXT}>Loading commit graph…</p> },
)

function ActivityPanels({ series }: { series: Day[] }) {
  return (
    <>
      <Panel
        title="Commits per day"
        caption={`Last ${Math.min(HISTORY_DAYS, series.length)} days with activity.`}
      >
        <VaultActivityChart series={series} />
      </Panel>

      <Panel title="Activity calendar" caption="Vault changes grouped by day.">
        <VaultActivityCalendar series={series} />
      </Panel>

      <Panel title="Commit graph" caption="How the vault's history branches and merges.">
        <VaultCommitGraph />
      </Panel>
    </>
  )
}

export default function Dashboard() {
  const { state, retry } = useGitActivity()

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
        <SearchPanel />
        {state.status === ActivityStatus.error && (
          <ActivityError message={state.message} onRetry={retry} />
        )}
        {state.status === ActivityStatus.ready && state.series.length === 0 && <EmptyVault />}
        {state.status === ActivityStatus.ready && state.series.length > 0 && (
          <ActivityPanels series={state.series} />
        )}
      </main>
    </div>
  )
}
