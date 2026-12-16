import { useVaultStore } from "@alexander-llm/store"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { VaultMarkdown } from "@/components/vault-markdown"
import { MUTED_TEXT } from "@/lib/styles"
import { cn } from "@/lib/utils"
import { type CompileMode, CompileModeBadge, KindBadge } from "./file-badges"
import { pathKind } from "./path-kind"
import { vaultFileUrl } from "./vault-file-url"

function readCompileMode(markdown: string | null): CompileMode | null {
  if (!markdown) return null
  const m = markdown.match(/^compileMode:\s*"?(llm|passthrough)"?\s*$/m)
  return (m?.[1] as CompileMode | undefined) ?? null
}

function contentSummary(content: string | null, loading: boolean): string {
  if (loading) return "Loading…"
  return content !== null ? `${content.length} characters` : " "
}

function RawLink({ path }: { path: string }) {
  return (
    <Link
      href={vaultFileUrl(path)}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "inline-flex items-center justify-center rounded-lg border border-zinc-700 bg-transparent px-3 py-1.5 text-sm font-medium text-zinc-100 transition-colors",
        "hover:bg-zinc-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950",
      )}
    >
      Raw markdown
    </Link>
  )
}

function ViewerHeader() {
  const selected = useVaultStore((s) => s.selected)
  const content = useVaultStore((s) => s.content)
  const loadingFile = useVaultStore((s) => s.loadingFile)
  const compileMode = readCompileMode(content)

  return (
    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 border-b border-zinc-800/80 pb-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {selected && <KindBadge kind={pathKind(selected)} />}
          {compileMode && <CompileModeBadge mode={compileMode} />}
          <CardTitle className="break-all font-mono text-sm text-zinc-200">
            {selected ?? "—"}
          </CardTitle>
        </div>
        <CardDescription className="font-mono text-xs">
          {contentSummary(content, loadingFile)}
        </CardDescription>
      </div>
      {selected && <RawLink path={selected} />}
    </CardHeader>
  )
}

function ViewerBody() {
  const selected = useVaultStore((s) => s.selected)
  const content = useVaultStore((s) => s.content)
  const loadingFile = useVaultStore((s) => s.loadingFile)

  if (selected && !loadingFile && content !== null) return <VaultMarkdown content={content} />
  return (
    <p className={MUTED_TEXT}>
      {selected && loadingFile ? "Loading markdown…" : "Select a file from the list."}
    </p>
  )
}

export function FileViewer() {
  const err = useVaultStore((s) => s.error)

  return (
    <Card className="min-h-[320px] border-zinc-800 bg-zinc-900/50">
      <ViewerHeader />
      <CardContent className="pt-6">
        {err && <p className="mb-4 text-sm text-red-400">{err}</p>}
        <ViewerBody />
      </CardContent>
    </Card>
  )
}
