/** Top-level vault folders that may be browsed. */
export const VaultRoots = { raw: "raw", wiki: "wiki", system: "system" } as const

export type VaultRoot = (typeof VaultRoots)[keyof typeof VaultRoots]

export const VAULT_ROOTS: readonly VaultRoot[] = Object.values(VaultRoots)
