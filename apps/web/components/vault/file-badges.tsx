import { cn } from "@/lib/utils"
import { KIND_CLASSES, KIND_LABEL, type PathKind } from "./path-kind"

export type CompileMode = "llm" | "passthrough"

const BADGE = "rounded px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wide"

const MODE_CLASSES: Record<CompileMode, string> = {
  llm: "bg-sky-950 text-sky-400",
  passthrough: "bg-amber-950 text-amber-300",
}

export function KindBadge({ kind }: { kind: PathKind }) {
  return <span className={cn(BADGE, KIND_CLASSES[kind])}>{KIND_LABEL[kind]}</span>
}

export function CompileModeBadge({ mode }: { mode: CompileMode }) {
  return (
    <span className={cn(BADGE, MODE_CLASSES[mode])} title="From page frontmatter compileMode">
      {mode}
    </span>
  )
}
