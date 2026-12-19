import { useCallback, useEffect, useState } from "react"

export type Day = { date: string; count: number }

export const ActivityStatus = { loading: "loading", ready: "ready", error: "error" } as const

export type ActivityState =
  | { status: typeof ActivityStatus.loading }
  | { status: typeof ActivityStatus.ready; series: Day[] }
  | { status: typeof ActivityStatus.error; message: string }

type ActivityJson = { ok: boolean; data?: { series: Day[] }; error?: string }

export function useGitActivity(): { state: ActivityState; retry: () => void } {
  const [state, setState] = useState<ActivityState>({ status: ActivityStatus.loading })
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt re-runs the fetch on retry
  useEffect(() => {
    let cancelled = false
    setState({ status: ActivityStatus.loading })
    void (async () => {
      try {
        const res = await fetch("/api/git-activity")
        const json = (await res.json()) as ActivityJson
        if (cancelled) return
        if (res.ok && json.ok && json.data)
          setState({ status: ActivityStatus.ready, series: json.data.series })
        else
          setState({
            status: ActivityStatus.error,
            message: json.error ?? `Request failed (${res.status})`,
          })
      } catch (e) {
        if (!cancelled) setState({ status: ActivityStatus.error, message: String(e) })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { state, retry }
}
