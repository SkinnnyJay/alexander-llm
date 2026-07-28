import { createStore } from "zustand/vanilla"

export interface PageSummary {
  pageId: string
  title: string
  vaultPath: string
  kind: string
}

export interface VaultSlice {
  pages: PageSummary[]
  loading: boolean
  error: string | null
  setPages: (pages: PageSummary[]) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  reset: () => void
}

const initialState = { pages: [] as PageSummary[], loading: false, error: null as string | null }

export const createVaultStore = () =>
  createStore<VaultSlice>((set) => ({
    ...initialState,
    setPages: (pages) => set({ pages, error: null }),
    setLoading: (loading) => set({ loading }),
    setError: (error) => set({ error, loading: false }),
    reset: () => set(initialState),
  }))

export const useVaultStore = createVaultStore()
