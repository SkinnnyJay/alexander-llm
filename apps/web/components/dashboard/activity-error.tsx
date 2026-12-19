import { PlainButton } from "@/components/ui/plain-button"

export function ActivityError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section
      role="alert"
      className="rounded-xl border border-red-900 bg-zinc-900/50 p-8 text-center"
    >
      <h2 className="text-base font-semibold text-zinc-200 mb-2">Could not load vault activity</h2>
      <p className="text-sm text-zinc-400 mb-5 break-all">{message}</p>
      <PlainButton
        onClick={onRetry}
        className="rounded-lg bg-amber-600 text-zinc-950 hover:bg-amber-500 px-4 py-2 text-sm font-medium transition-colors"
      >
        Retry
      </PlainButton>
    </section>
  )
}
