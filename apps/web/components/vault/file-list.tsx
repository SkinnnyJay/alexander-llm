import { useVaultStore } from "@alexander-llm/store"
import { useMemo } from "react"
import { FileRow } from "./file-row"
import { topFolder } from "./path-kind"

export function FileList({ paths }: { paths: string[] }) {
  const selected = useVaultStore((s) => s.selected)
  const setSelected = useVaultStore((s) => s.setSelected)

  const grouped = useMemo(() => {
    const m: Record<string, string[]> = {}
    for (const p of paths) {
      const top = topFolder(p)
      m[top] ??= []
      m[top].push(p)
    }
    return m
  }, [paths])

  return Object.keys(grouped)
    .sort()
    .map((top) => (
      <div key={top} className="mb-4 last:mb-0">
        <div className="sticky top-0 bg-zinc-900/95 py-1 text-xs font-medium uppercase tracking-wide text-zinc-400">
          {top}/
        </div>
        <ul className="mt-1 space-y-0.5">
          {(grouped[top] ?? []).map((p) => (
            <FileRow key={p} path={p} selected={selected === p} onSelect={setSelected} />
          ))}
        </ul>
      </div>
    ))
}
