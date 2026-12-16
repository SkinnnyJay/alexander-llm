import Link from "next/link"
import { StatusCard } from "@/components/status-card"

export default function NotFound() {
  return (
    <StatusCard label="404" title="Page not found">
      <p className="text-sm text-zinc-400 mb-6">This page does not exist or has been moved.</p>
      <Link
        href="/"
        className="inline-flex items-center justify-center rounded-lg bg-amber-600 hover:bg-amber-500 px-4 py-2 text-sm font-medium transition-colors"
      >
        Back to dashboard
      </Link>
    </StatusCard>
  )
}
