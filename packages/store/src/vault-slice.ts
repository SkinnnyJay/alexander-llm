import { create } from "zustand"

export interface PageSummary {
  pageId: string
  title: string
  vaultPath: string
  kind: string
}

export interface VaultSlice {
  paths: string[]
  selected: string | null
  content: string | null
  filter: string
  loadingTree: boolean
  loadingFile: boolean
  error: string | null
  setPaths: (paths: string[]) => void
  setSelected: (selected: string | null) => void
  setContent: (content: string | null) => void
  setFilter: (filter: string) => void
  setLoadingTree: (loading: boolean) => void
  setLoadingFile: (loading: boolean) => void
  setError: (error: string | null) => void
  reset: () => void
}

const initial = {
  paths: [] as string[],
  selected: null as string | null,
  content: null as string | null,
  filter: "",
  loadingTree: false,
  loadingFile: false,
  error: null as string | null,
}

/** React hook store for the vault browser (web). */
export const useVaultStore = create<VaultSlice>((set) => ({
  ...initial,
  setPaths: (paths) => set({ paths, error: null }),
  setSelected: (selected) => set({ selected }),
  setContent: (content) => set({ content }),
  setFilter: (filter) => set({ filter }),
  setLoadingTree: (loadingTree) => set({ loadingTree }),
  setLoadingFile: (loadingFile) => set({ loadingFile }),
  setError: (error) => set({ error, loadingTree: false, loadingFile: false }),
  reset: () => set(initial),
}))
