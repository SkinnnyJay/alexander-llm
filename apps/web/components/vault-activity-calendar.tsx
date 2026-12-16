"use client"

import { useMemo } from "react"
import { ActivityCalendar } from "react-activity-calendar"

type Day = { date: string; count: number }

function toLevels(series: Day[]) {
  const max = Math.max(...series.map((d) => d.count), 1)
  return series.map((d) => ({
    date: d.date,
    count: d.count,
    level: d.count === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((d.count / max) * 4))),
  }))
}

export function VaultActivityCalendar({ series }: { series: Day[] }) {
  const data = useMemo(() => toLevels(series), [series])
  if (data.length === 0) return null
  return (
    <div
      className="vault-calendar overflow-x-auto py-2"
      role="img"
      aria-label="Vault git activity calendar"
    >
      <ActivityCalendar
        data={data}
        theme={{
          light: ["#18181b", "#422006", "#713f12", "#ca8a04", "#f59e0b"],
          dark: ["#18181b", "#422006", "#713f12", "#ca8a04", "#f59e0b"],
        }}
        colorScheme="dark"
        blockSize={11}
        blockMargin={3}
        fontSize={11}
        labels={{
          months: [
            "Jan",
            "Feb",
            "Mar",
            "Apr",
            "May",
            "Jun",
            "Jul",
            "Aug",
            "Sep",
            "Oct",
            "Nov",
            "Dec",
          ],
          weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
          totalCount: "{{count}} commits in {{year}}",
          legend: { less: "Less", more: "More" },
        }}
      />
    </div>
  )
}
