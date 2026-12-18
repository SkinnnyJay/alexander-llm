import Link from "next/link"
import { SiteNav } from "@/components/site-nav"
import { CAPTION_TEXT, MUTED_TEXT } from "@/lib/styles"

function RunFromCli() {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-3">
      <h2 className="text-sm font-medium text-zinc-200">Run from the CLI</h2>
      <p className="text-sm text-zinc-400">
        Requires Docker. Config + workspace must be local paths you own.
      </p>
      <code className="block rounded bg-zinc-800 px-3 py-2 text-sm font-mono text-amber-200/90">
        pnpm compendium research -c research.yaml -w /path/to/workspace
      </code>
      <p className={CAPTION_TEXT}>
        Fixture: <code className="text-zinc-400">fixtures/labwiki-mini-repo/</code>. See{" "}
        <Link href="/vault" className="text-amber-400 hover:underline">
          Vault
        </Link>{" "}
        after a run for wiki pages written by the judge.
      </p>
    </section>
  )
}

export default function ResearchPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-8">
      <header className="max-w-3xl mx-auto mb-10 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">LabWiki</h1>
          <p className="text-zinc-400 text-sm mt-1">
            LabWiki turns a hypothesis into an experiment, measures it and has a judge decide what
            becomes knowledge. Runs happen in Docker and results are written to the vault.
          </p>
        </div>
        <SiteNav current="research" />
      </header>

      <main className="max-w-3xl mx-auto space-y-8">
        <section className="space-y-3 text-sm text-zinc-300">
          <p>
            LabWiki is Compendium&rsquo;s research loop. Each run executes on its own git branch;
            the judge decides whether results merge into the main vault. Failed runs stay in
            history.
          </p>
          <pre className="rounded-lg border border-zinc-800 bg-zinc-900/80 p-4 font-mono text-xs text-amber-200/90 overflow-x-auto">
            {`Hypothesis → Experiment → Measure → Judge → Knowledge
     ↑                                          |
     └──────────────────────────────────────────┘`}
          </pre>
        </section>

        <RunFromCli />

        <section className={MUTED_TEXT}>
          Agent recipes: <code className="text-zinc-400">agents/recipes.md</code> · LabWiki guide:
          docs/labwiki.md section.
        </section>
      </main>
    </div>
  )
}
