import { useVaultStore } from "@alexander-llm/store"
import { useCallback, useEffect } from "react"
import { vaultFileUrl } from "./vault-file-url"

type FileJson = { ok: boolean; data?: { path: string; content: string }; error?: string }

/** Loads the selected file into the store. */
export function useVaultFile(): void {
  const selected = useVaultStore((s) => s.selected)
  const setSelected = useVaultStore((s) => s.setSelected)
  const setContent = useVaultStore((s) => s.setContent)
  const setLoadingFile = useVaultStore((s) => s.setLoadingFile)
  const setError = useVaultStore((s) => s.setError)

  const loadFile = useCallback(
    async (path: string) => {
      setLoadingFile(true)
      setContent(null)
      setError(null)
      try {
        const res = await fetch(vaultFileUrl(path))
        const json = (await res.json()) as FileJson
        if (!json.ok) {
          setError(json.error ?? "Failed to load file")
          setContent(null)
          return
        }
        setContent(json.data?.content ?? "")
        setSelected(json.data?.path ?? path)
      } catch (e) {
        setError(String(e))
        setContent(null)
      } finally {
        setLoadingFile(false)
      }
    },
    [setContent, setSelected, setLoadingFile, setError],
  )

  useEffect(() => {
    if (!selected) return
    void loadFile(selected)
  }, [selected, loadFile])
}
