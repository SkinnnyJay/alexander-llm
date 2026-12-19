"use client"

import { useEffect } from "react"
import { StatusCard } from "@/components/status-card"
import { PlainButton } from "@/components/ui/plain-button"

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <StatusCard label="error" title="Something went wrong">
      <p className="text-sm text-zinc-400 mb-6 break-all">
        {error.message || "An unexpected error occurred."}
      </p>
      <PlainButton
        onClick={reset}
        className="rounded-lg bg-amber-600 text-zinc-950 hover:bg-amber-500 px-4 py-2 text-sm font-medium transition-colors"
      >
        Try again
      </PlainButton>
    </StatusCard>
  )
}
