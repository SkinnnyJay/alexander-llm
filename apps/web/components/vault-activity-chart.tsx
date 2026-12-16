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
import { MUTED_TEXT } from "@/lib/styles"
import { AMBER, SURFACE } from "@/lib/theme"

type Day = { date: string; count: number }

export const HISTORY_DAYS = 28
/** Drops the `YYYY-` prefix of an ISO date. */
const MONTH_DAY_OFFSET = 5
const FILL_PARENT = "100%"
const AXIS_TICK = { fill: "#a1a1aa", fontSize: 11 }

export function VaultActivityChart({ series }: { series: Day[] }) {
  const slice = series.slice(-HISTORY_DAYS)
  const data = slice.map((d) => ({
    date: d.date.slice(MONTH_DAY_OFFSET),
    commits: d.count,
  }))
  if (data.length === 0) {
    return <p className={MUTED_TEXT}>No git activity in range.</p>
  }
  return (
    <div className="h-48 w-full" role="img" aria-label="Vault commit activity area chart">
      <ResponsiveContainer width={FILL_PARENT} height={FILL_PARENT}>
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="vaultActivity" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={AMBER} stopOpacity={0.5} />
              <stop offset={FILL_PARENT} stopColor={AMBER} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={AXIS_TICK} />
          <YAxis allowDecimals={false} tick={AXIS_TICK} width={28} />
          <Tooltip
            contentStyle={{ background: SURFACE, border: "1px solid #3f3f46", borderRadius: 8 }}
            labelStyle={{ color: "#e4e4e7" }}
          />
          <Area type="monotone" dataKey="commits" stroke={AMBER} fill="url(#vaultActivity)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
