/**
 * Failed-login limiter, separate from the general request limiter: five wrong passwords
 * lock an address out for the rest of a 15 minute window. Only failures count, so a
 * successful login never uses the budget up. In memory; resets on restart.
 */
const MS_PER_MINUTE = 60_000
const WINDOW_MINUTES = 15
const WINDOW_MS = WINDOW_MINUTES * MS_PER_MINUTE
const MAX_FAILURES = 5

const failures = new Map<string, number[]>()

function recent(key: string, now: number): number[] {
  const live = (failures.get(key) ?? []).filter((t) => t > now - WINDOW_MS)
  if (live.length > 0) failures.set(key, live)
  else failures.delete(key)
  return live
}

/** Milliseconds until the address may try again, or 0 when it is not locked out. */
export function loginLockoutMs(key: string): number {
  const now = Date.now()
  const live = recent(key, now)
  const [oldest = now] = live
  return live.length >= MAX_FAILURES ? oldest + WINDOW_MS - now : 0
}

export function recordLoginFailure(key: string): void {
  const now = Date.now()
  failures.set(key, [...recent(key, now), now])
}

/** Test hook. */
export function resetLoginThrottle(): void {
  failures.clear()
}
