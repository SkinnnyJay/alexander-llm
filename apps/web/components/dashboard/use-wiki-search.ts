import { useCallback, useState } from "react"

export type Hit = { vaultPath: string; title: string; snippet: string }

export function useWikiSearch() {
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<Hit[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)

  const runSearch = useCallback(async () => {
    if (!query.trim()) return
    setLoading(true)
    setErr(null)
    setSearched(false)
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`)
      const json = (await res.json()) as { ok: boolean; data?: { hits: Hit[] }; error?: string }
      if (!json.ok) setErr(json.error ?? "Search failed")
      else {
        setHits(json.data?.hits ?? [])
        setSearched(true)
      }
    } catch (e) {
      setErr(String(e))
    } finally {
      setLoading(false)
    }
  }, [query])

  return { query, setQuery, hits, loading, err, searched, runSearch }
}
