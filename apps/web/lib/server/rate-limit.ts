/**
 * In-memory sliding-window rate limiter.
 * Only active when COMP_PUBLIC_MODE=1. Resets on process restart.
 */

interface WindowEntry {
  timestamps: number[]
}

const store = new Map<string, WindowEntry>()

const MS_PER_MINUTE = 60_000
const CLEANUP_INTERVAL_MINUTES = 5
const DEFAULT_WINDOW_MS = MS_PER_MINUTE
const DEFAULT_MAX_REQUESTS = 60

let lastCleanup = Date.now()
const CLEANUP_INTERVAL_MS = CLEANUP_INTERVAL_MINUTES * MS_PER_MINUTE

function cleanup(windowMs: number) {
  const now = Date.now()
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return
  lastCleanup = now
  const cutoff = now - windowMs
  const toDelete: string[] = []
  store.forEach((entry, key) => {
    entry.timestamps = entry.timestamps.filter((t) => t > cutoff)
    if (entry.timestamps.length === 0) toDelete.push(key)
  })
  for (const key of toDelete) store.delete(key)
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetMs: number
}

export function checkRateLimit(
  ip: string,
  opts?: { windowMs?: number; maxRequests?: number },
): RateLimitResult {
  const windowMs = opts?.windowMs ?? DEFAULT_WINDOW_MS
  const maxRequests = opts?.maxRequests ?? DEFAULT_MAX_REQUESTS
  const now = Date.now()
  const cutoff = now - windowMs

  cleanup(windowMs)

  let entry = store.get(ip)
  if (!entry) {
    entry = { timestamps: [] }
    store.set(ip, entry)
  }

  entry.timestamps = entry.timestamps.filter((t) => t > cutoff)
  const count = entry.timestamps.length

  if (count >= maxRequests) {
    const [oldest = now] = entry.timestamps
    return { allowed: false, remaining: 0, resetMs: oldest + windowMs - now }
  }

  entry.timestamps.push(now)
  return { allowed: true, remaining: maxRequests - count - 1, resetMs: windowMs }
}

/** Reset store — for testing */
export function resetRateLimitStore(): void {
  store.clear()
}
