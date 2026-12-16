import { Button, DEFAULT_VARIANT } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { KIND_CLASSES, KIND_LABEL, pathKind } from "./path-kind"

export function FileRow({
  path,
  selected,
  onSelect,
}: {
  path: string
  selected: boolean
  onSelect: (path: string) => void
}) {
  const kind = pathKind(path)
  return (
    <li>
      <Button
        type="button"
        variant={selected ? DEFAULT_VARIANT : "ghost"}
        className="h-auto w-full justify-start whitespace-normal px-2 py-1.5 text-left font-mono text-xs gap-2"
        onClick={() => onSelect(path)}
      >
        <span
          className={cn(
            "shrink-0 rounded px-1 py-0.5 text-[10px] uppercase tracking-wide",
            KIND_CLASSES[kind],
          )}
        >
          {KIND_LABEL[kind]}
        </span>
        <span className="min-w-0 break-all">{path}</span>
      </Button>
    </li>
  )
}
