import { StatusScreen } from "@/components/status-screen"
import { MUTED_TEXT } from "@/lib/styles"

export default function Loading() {
  return (
    <StatusScreen>
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-700 border-t-amber-500"
          aria-hidden="true"
        />
        <p className={MUTED_TEXT}>Loading…</p>
      </div>
    </StatusScreen>
  )
}
