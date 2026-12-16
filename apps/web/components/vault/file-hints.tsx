import { MUTED_TEXT, PATH_TEXT } from "@/lib/styles"

function countLabel(total: number, shown: number, filtering: boolean): string {
  if (filtering) return `${shown} of ${total} files`
  if (shown < total) return `showing ${shown} of ${total}`
  return `${total} file${total === 1 ? "" : "s"}`
}

export function FileCount(props: { total: number; shown: number; filtering: boolean }) {
  if (props.total === 0) return null
  return (
    <p className="mb-2 text-xs text-zinc-600">
      {countLabel(props.total, props.shown, props.filtering)}
    </p>
  )
}

export function EmptyVaultHint() {
  return (
    <p className={MUTED_TEXT}>
      No markdown found under the vault. Add files under <code className={PATH_TEXT}>raw/</code>,{" "}
      <code className={PATH_TEXT}>wiki/</code>, or <code className={PATH_TEXT}>system/</code>, or
      run ingest/compile from the CLI.
    </p>
  )
}
