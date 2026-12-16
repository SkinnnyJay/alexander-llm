import type * as React from "react"

export function Panel({
  title,
  caption,
  children,
}: {
  title: string
  caption?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6">
      <h2 className="text-sm font-medium text-zinc-300 mb-3">{title}</h2>
      {children}
      {caption && <p className="text-xs text-zinc-500 mt-2">{caption}</p>}
    </section>
  )
}
