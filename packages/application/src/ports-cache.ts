/** Optional derived / LLM response cache; swap for Redis without changing use cases. */
export interface CachePort {
  get(key: string): Promise<string | undefined>
  set(key: string, value: string, ttlMs?: number): Promise<void>
}

export class InMemoryCachePort implements CachePort {
  private readonly store = new Map<string, { value: string; exp?: number }>()

  async get(key: string): Promise<string | undefined> {
    const e = this.store.get(key)
    if (!e) return undefined
    if (e.exp !== undefined && Date.now() > e.exp) {
      this.store.delete(key)
      return undefined
    }
    return e.value
  }

  async set(key: string, value: string, ttlMs?: number): Promise<void> {
    if (ttlMs === undefined) {
      this.store.set(key, { value })
    } else {
      this.store.set(key, { value, exp: Date.now() + ttlMs })
    }
  }
}
