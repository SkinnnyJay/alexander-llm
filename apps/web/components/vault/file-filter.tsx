import { useVaultStore } from "@alexander-llm/store"
import { useId } from "react"

export function FileFilter() {
  const filter = useVaultStore((s) => s.filter)
  const setFilter = useVaultStore((s) => s.setFilter)
  const sidebarFilterId = useId()

  return (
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
  )
}
