import { useVaultStore } from "@alexander-llm/store"
import { useEffect } from "react"

type TreeJson = { ok: boolean; data?: { paths: string[] }; error?: string }

/** Loads the file list once and keeps the previous selection when it still exists. */
export function useVaultTree(): void {
  const setPaths = useVaultStore((s) => s.setPaths)
  const setSelected = useVaultStore((s) => s.setSelected)
  const setLoadingTree = useVaultStore((s) => s.setLoadingTree)
  const setError = useVaultStore((s) => s.setError)

  useEffect(() => {
    void (async () => {
      setLoadingTree(true)
      setError(null)
      try {
        const res = await fetch("/api/vault-tree")
        const json = (await res.json()) as TreeJson
        if (!json.ok) {
          setError(json.error ?? "Failed to list vault files")
          return
        }
        const list = json.data?.paths ?? []
        setPaths(list)
        const prev = useVaultStore.getState().selected
        setSelected(prev && list.includes(prev) ? prev : (list[0] ?? null))
      } catch (e) {
        setError(String(e))
      } finally {
        setLoadingTree(false)
      }
    })()
  }, [setPaths, setSelected, setLoadingTree, setError])
}
