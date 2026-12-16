import type * as React from "react"

export function StatusScreen({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-8">
      {children}
    </div>
  )
}
