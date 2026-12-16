"use client"

import { useMemo } from "react"
import { ActivityCalendar } from "react-activity-calendar"
import { AMBER, SURFACE } from "@/lib/theme"

type Day = { date: string; count: number }

const MAX_LEVEL = 4
const LEVEL_COLORS = [SURFACE, "#422006", "#713f12", "#ca8a04", AMBER]

const LABELS = {
  months: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "),
  weekdays: "Sun Mon Tue Wed Thu Fri Sat".split(" "),
  totalCount: "{{count}} commits in {{year}}",
  legend: { less: "Less", more: "More" },
}

function toLevels(series: Day[]) {
  const max = Math.max(...series.map((d) => d.count), 1)
  return series.map((d) => ({
    date: d.date,
    count: d.count,
    level:
      d.count === 0 ? 0 : Math.min(MAX_LEVEL, Math.max(1, Math.ceil((d.count / max) * MAX_LEVEL))),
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
          light: LEVEL_COLORS,
          dark: LEVEL_COLORS,
        }}
        colorScheme="dark"
        blockSize={11}
        blockMargin={3}
        fontSize={11}
        labels={LABELS}
      />
    </div>
  )
}
