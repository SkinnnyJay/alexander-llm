"use client"

import { useVaultStore } from "@alexander-llm/store"
import Link from "next/link"
import { useCallback, useEffect, useId, useMemo } from "react"
import { SiteNav } from "@/components/site-nav"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { VaultMarkdown } from "@/components/vault-markdown"
import { cn } from "@/lib/utils"

type TreeJson = { ok: boolean; data?: { paths: string[] }; error?: string }
type FileJson = { ok: boolean; data?: { path: string; content: string }; error?: string }

const CAP = 500

function pathKind(path: string): "raw" | "wiki" | "system" | "other" {
  if (path.startsWith("raw/")) return "raw"
  if (path.startsWith("wiki/")) return "wiki"
  if (path.startsWith("system/")) return "system"
  return "other"
}

const KIND_LABEL: Record<ReturnType<typeof pathKind>, string> = {
  raw: "raw",
  wiki: "wiki",
  system: "system",
  other: "file",
}

function readCompileMode(markdown: string | null): "llm" | "passthrough" | null {
  if (!markdown) return null
  const m = markdown.match(/^compileMode:\s*"?(llm|passthrough)"?\s*$/m)
  return m?.[1] === "llm" || m?.[1] === "passthrough" ? m[1] : null
}

export default function VaultPage() {
  const paths = useVaultStore((s) => s.paths)
  const selected = useVaultStore((s) => s.selected)
  const content = useVaultStore((s) => s.content)
  const filter = useVaultStore((s) => s.filter)
  const loadingTree = useVaultStore((s) => s.loadingTree)
  const loadingFile = useVaultStore((s) => s.loadingFile)
  const err = useVaultStore((s) => s.error)
  const setPaths = useVaultStore((s) => s.setPaths)
  const setSelected = useVaultStore((s) => s.setSelected)
  const setContent = useVaultStore((s) => s.setContent)
  const setFilter = useVaultStore((s) => s.setFilter)
  const setLoadingTree = useVaultStore((s) => s.setLoadingTree)
  const setLoadingFile = useVaultStore((s) => s.setLoadingFile)
  const setError = useVaultStore((s) => s.setError)

  const sidebarFilterId = useId()

  useEffect(() => {
    void (async () => {
      setLoadingTree(true)
      setError(null)
      try {
        const res = await fetch("/api/vault-tree")
        const json = (await res.json()) as TreeJson
        if (!json.ok) {
          setError(json.error ?? "Failed to list vault files")
          return
        }
        const list = json.data?.paths ?? []
        setPaths(list)
        const prev = useVaultStore.getState().selected
        setSelected(prev && list.includes(prev) ? prev : (list[0] ?? null))
      } catch (e) {
        setError(String(e))
      } finally {
        setLoadingTree(false)
      }
    })()
  }, [setPaths, setSelected, setLoadingTree, setError])

  const loadFile = useCallback(
    async (path: string) => {
      setLoadingFile(true)
      setContent(null)
      setError(null)
      try {
        const res = await fetch(`/api/vault-file?path=${encodeURIComponent(path)}`)
        const json = (await res.json()) as FileJson
        if (!json.ok) {
          setError(json.error ?? "Failed to load file")
          setContent(null)
          return
        }
        setContent(json.data?.content ?? "")
        setSelected(json.data?.path ?? path)
      } catch (e) {
        setError(String(e))
        setContent(null)
      } finally {
        setLoadingFile(false)
      }
    },
    [setContent, setSelected, setLoadingFile, setError],
  )

  useEffect(() => {
    if (!selected) return
    void loadFile(selected)
  }, [selected, loadFile])

  const filteredPaths = useMemo(() => {
    const q = filter.trim().toLowerCase()
    const matched = q ? paths.filter((p) => p.toLowerCase().includes(q)) : paths
    return matched.slice(0, CAP)
  }, [paths, filter])

  const grouped = useMemo(() => {
    const m: Record<string, string[]> = {}
    for (const p of filteredPaths) {
      const top = p.split("/")[0] ?? "other"
      m[top] ??= []
      m[top].push(p)
    }
    return m
  }, [filteredPaths])

  const selectedKind = selected ? pathKind(selected) : null
  const compileMode = readCompileMode(content)

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800 bg-zinc-950/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Vault browser</h1>
            <p className="mt-0.5 text-sm text-zinc-400">
              <span className="text-zinc-500">raw/</span> = ingested sources ·{" "}
              <span className="text-zinc-500">wiki/</span> = wiki pages (LLM or passthrough) ·{" "}
              <span className="text-zinc-500">system/</span> = index &amp; journal.
            </p>
          </div>
          <SiteNav current="vault" />
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[minmax(0,280px)_1fr]">
        <Card className="h-fit border-zinc-800 bg-zinc-900/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Files</CardTitle>
            {loadingTree && <CardDescription>Loading…</CardDescription>}
          </CardHeader>
          <CardContent className="pt-0">
            <div className="mb-2">
              <label htmlFor={sidebarFilterId} className="sr-only">
                Filter files
              </label>
              <input
                id={sidebarFilterId}
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter files…"
                className="w-full rounded-md bg-zinc-950 border border-zinc-700 px-2 py-1 text-xs font-mono"
                aria-label="Filter vault files"
              />
            </div>
            {paths.length > 0 && (
              <p className="mb-2 text-xs text-zinc-600">
                {filter.trim()
                  ? `${filteredPaths.length} of ${paths.length} files`
                  : filteredPaths.length < paths.length
                    ? `showing ${filteredPaths.length} of ${paths.length}`
                    : `${paths.length} file${paths.length === 1 ? "" : "s"}`}
              </p>
            )}
            <div className="max-h-[min(70vh,600px)] overflow-y-auto">
              {Object.keys(grouped)
                .sort()
                .map((top) => (
                  <div key={top} className="mb-4 last:mb-0">
                    <div className="sticky top-0 bg-zinc-900/95 py-1 text-xs font-medium uppercase tracking-wide text-zinc-500">
                      {top}/
                    </div>
                    <ul className="mt-1 space-y-0.5">
                      {(grouped[top] ?? []).map((p) => {
                        const kind = pathKind(p)
                        return (
                          <li key={p}>
                            <Button
                              type="button"
                              variant={selected === p ? "default" : "ghost"}
                              className="h-auto w-full justify-start whitespace-normal px-2 py-1.5 text-left font-mono text-xs gap-2"
                              onClick={() => setSelected(p)}
                            >
                              <span
                                className={cn(
                                  "shrink-0 rounded px-1 py-0.5 text-[10px] uppercase tracking-wide",
                                  kind === "wiki" && "bg-emerald-950 text-emerald-400",
                                  kind === "raw" && "bg-amber-950 text-amber-400",
                                  kind === "system" && "bg-zinc-800 text-zinc-400",
                                  kind === "other" && "bg-zinc-800 text-zinc-500",
                                )}
                              >
                                {KIND_LABEL[kind]}
                              </span>
                              <span className="min-w-0 break-all">{p}</span>
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
              {!loadingTree && paths.length === 0 && (
                <p className="text-sm text-zinc-500">
                  No markdown found under the vault. Add files under{" "}
                  <code className="text-amber-200/80">raw/</code>,{" "}
                  <code className="text-amber-200/80">wiki/</code>, or{" "}
                  <code className="text-amber-200/80">system/</code>, or run ingest/compile from the
                  CLI.
                </p>
              )}
              {!loadingTree && filter.trim() && filteredPaths.length === 0 && paths.length > 0 && (
                <p className="text-xs text-zinc-500">No files match &ldquo;{filter}&rdquo;</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="min-h-[320px] border-zinc-800 bg-zinc-900/50">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedKind && (
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide",
                      selectedKind === "wiki" && "bg-emerald-950 text-emerald-400",
                      selectedKind === "raw" && "bg-amber-950 text-amber-400",
                      selectedKind === "system" && "bg-zinc-800 text-zinc-400",
                      selectedKind === "other" && "bg-zinc-800 text-zinc-500",
                    )}
                  >
                    {KIND_LABEL[selectedKind]}
                  </span>
                )}
                {compileMode && (
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide",
                      compileMode === "llm" && "bg-sky-950 text-sky-400",
                      compileMode === "passthrough" && "bg-amber-950 text-amber-300",
                    )}
                    title="From page frontmatter compileMode"
                  >
                    {compileMode}
                  </span>
                )}
                <CardTitle className="break-all font-mono text-sm text-zinc-200">
                  {selected ?? "—"}
                </CardTitle>
              </div>
              <CardDescription className="font-mono text-xs">
                {loadingFile ? "Loading…" : content !== null ? `${content.length} characters` : " "}
              </CardDescription>
            </div>
            {selected && (
              <Link
                href={`/api/vault-file?path=${encodeURIComponent(selected)}`}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  "inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-transparent px-3 py-1.5 text-sm font-medium text-zinc-100 transition-colors",
                  "hover:bg-zinc-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
                )}
              >
                Raw markdown
              </Link>
            )}
          </CardHeader>
          <CardContent className="pt-6">
            {err && <p className="mb-4 text-sm text-red-400">{err}</p>}
            {selected && !loadingFile && content !== null ? (
              <VaultMarkdown content={content} />
            ) : selected && loadingFile ? (
              <p className="text-sm text-zinc-500">Loading markdown…</p>
            ) : (
              <p className="text-sm text-zinc-500">Select a file from the list.</p>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
