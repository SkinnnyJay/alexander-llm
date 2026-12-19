"use client"

import Link from "next/link"
import { PlainButton } from "@/components/ui/plain-button"
import { vaultFileHref } from "@/lib/vault-link"
import { Panel } from "./panel"
import { type Hit, useWikiSearch } from "./use-wiki-search"

function SearchResults({ hits }: { hits: Hit[] }) {
  return (
    <ul className="mt-4 space-y-3" aria-label="Search results">
      {hits.map((h) => (
        <li key={h.vaultPath} className="text-sm border-b border-zinc-800 pb-3">
          <Link
            href={vaultFileHref(h.vaultPath)}
            className="font-medium text-amber-300 hover:text-amber-200 hover:underline"
          >
            {h.title}
          </Link>
          <div className="text-xs text-zinc-400 font-mono">{h.vaultPath}</div>
          <div className="text-zinc-400 mt-1">{h.snippet}</div>
        </li>
      ))}
    </ul>
  )
}

export function SearchPanel() {
  const { query, setQuery, hits, loading, err, searched, runSearch } = useWikiSearch()

  return (
    <Panel title="Search wiki">
      <search className="flex gap-2">
        <input
          className="flex-1 rounded-lg bg-zinc-950 border border-zinc-700 px-3 py-2 text-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Substring query…"
          onKeyDown={(e) => e.key === "Enter" && void runSearch()}
          aria-label="Search wiki pages"
        />
        <PlainButton
          onClick={() => void runSearch()}
          disabled={loading}
          className="rounded-lg bg-amber-600 text-zinc-950 hover:bg-amber-500 px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {loading ? "Searching…" : "Search"}
        </PlainButton>
      </search>
      {err && <p className="text-red-400 text-sm mt-2">{err}</p>}
      {searched && hits.length === 0 && !err && (
        <p className="text-sm text-zinc-400 mt-3">No results for &ldquo;{query}&rdquo;</p>
      )}
      <SearchResults hits={hits} />
    </Panel>
  )
}
