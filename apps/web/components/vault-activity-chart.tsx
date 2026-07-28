"use client"

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

type Day = { date: string; count: number }

export function VaultActivityChart({ series }: { series: Day[] }) {
  const slice = series.slice(-28)
  const data = slice.map((d) => ({
    date: d.date.slice(5),
    commits: d.count,
  }))
  if (data.length === 0) {
    return <p className="text-sm text-zinc-500">No git activity in range.</p>
  }
  return (
    <div className="h-48 w-full" role="img" aria-label="Vault commit activity area chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="vaultActivity" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.5} />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fill: "#a1a1aa", fontSize: 11 }} />
          <YAxis allowDecimals={false} tick={{ fill: "#a1a1aa", fontSize: 11 }} width={28} />
          <Tooltip
            contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: 8 }}
            labelStyle={{ color: "#e4e4e7" }}
          />
          <Area type="monotone" dataKey="commits" stroke="#f59e0b" fill="url(#vaultActivity)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
