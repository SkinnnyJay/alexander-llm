import { describe, it, expect, beforeEach } from "vitest"
import { useVaultStore } from "../src/vault-slice"

describe("useVaultStore", () => {
  beforeEach(() => {
    useVaultStore.getState().reset()
  })

  it("starts empty", () => {
    const s = useVaultStore.getState()
    expect(s.paths).toEqual([])
    expect(s.selected).toBeNull()
    expect(s.loadingTree).toBe(false)
  })

  it("setPaths clears error", () => {
    useVaultStore.getState().setError("boom")
    useVaultStore.getState().setPaths(["wiki/a.md"])
    expect(useVaultStore.getState().paths).toEqual(["wiki/a.md"])
    expect(useVaultStore.getState().error).toBeNull()
  })

  it("setFilter updates filter", () => {
    useVaultStore.getState().setFilter("raw/")
    expect(useVaultStore.getState().filter).toBe("raw/")
  })
})
