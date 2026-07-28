export default function Loading() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-8">
      <div className="flex flex-col items-center gap-3">
        <div
          className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-700 border-t-amber-500"
          aria-hidden="true"
        />
        <p className="text-sm text-zinc-500">Loading…</p>
      </div>
    </div>
  )
}
