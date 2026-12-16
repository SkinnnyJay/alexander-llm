import type * as React from "react"
import { StatusScreen } from "./status-screen"

export function StatusCard({
  label,
  title,
  children,
}: {
  label: string
  title: string
  children: React.ReactNode
}) {
  return (
    <StatusScreen>
      <div className="max-w-md w-full rounded-xl border border-zinc-800 bg-zinc-900/50 p-8 text-center">
        <p className="text-zinc-500 text-xs font-mono mb-2">{label}</p>
        <h2 className="text-lg font-semibold text-zinc-100 mb-2">{title}</h2>
        {children}
      </div>
    </StatusScreen>
  )
}
