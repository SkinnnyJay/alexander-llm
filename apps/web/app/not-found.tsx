import Link from "next/link"

export default function NotFound() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-8">
      <div className="max-w-md w-full rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-center">
        <p className="text-zinc-500 text-xs font-mono mb-2">404</p>
        <h2 className="text-lg font-semibold text-zinc-100 mb-2">Page not found</h2>
        <p className="text-sm text-zinc-400 mb-6">
          This page does not exist or has been moved.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-sm font-medium transition-colors"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  )
}
