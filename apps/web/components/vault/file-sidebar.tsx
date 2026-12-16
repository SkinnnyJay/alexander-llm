import { useVaultStore } from "@alexander-llm/store"
import { useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { CAPTION_TEXT } from "@/lib/styles"
import { FileFilter } from "./file-filter"
import { EmptyVaultHint, FileCount } from "./file-hints"
import { FileList } from "./file-list"

const LISTED_FILES_CAP = 500

function useFilteredPaths(paths: string[], filter: string): string[] {
  return useMemo(() => {
    const q = filter.trim().toLowerCase()
    const matched = q ? paths.filter((p) => p.toLowerCase().includes(q)) : paths
    return matched.slice(0, LISTED_FILES_CAP)
  }, [paths, filter])
}

export function FileSidebar() {
  const paths = useVaultStore((s) => s.paths)
  const filter = useVaultStore((s) => s.filter)
  const loadingTree = useVaultStore((s) => s.loadingTree)
  const filteredPaths = useFilteredPaths(paths, filter)
  const filtering = Boolean(filter.trim())

  return (
    <Card className="h-fit border-zinc-800 bg-zinc-900/50">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Files</CardTitle>
        {loadingTree && <CardDescription>Loading…</CardDescription>}
      </CardHeader>
      <CardContent className="pt-0">
        <FileFilter />
        <FileCount total={paths.length} shown={filteredPaths.length} filtering={filtering} />
        <div className="max-h-[min(70vh,600px)] overflow-y-auto">
          <FileList paths={filteredPaths} />
          {!loadingTree && paths.length === 0 && <EmptyVaultHint />}
          {!loadingTree && filtering && filteredPaths.length === 0 && paths.length > 0 && (
            <p className={CAPTION_TEXT}>No files match &ldquo;{filter}&rdquo;</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
