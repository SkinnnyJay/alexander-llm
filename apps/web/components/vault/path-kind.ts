import { VAULT_ROOTS, type VaultRoot, VaultRoots } from "@/lib/vault-roots"

const OTHER_KIND = "other"

export type PathKind = VaultRoot | typeof OTHER_KIND

export function pathKind(path: string): PathKind {
  return VAULT_ROOTS.find((root) => path.startsWith(`${root}/`)) ?? OTHER_KIND
}

export const KIND_LABEL: Record<PathKind, string> = {
  ...VaultRoots,
  other: "file",
}

export const KIND_CLASSES: Record<PathKind, string> = {
  wiki: "bg-emerald-950 text-emerald-400",
  raw: "bg-amber-950 text-amber-400",
  system: "bg-zinc-800 text-zinc-400",
  other: "bg-zinc-800 text-zinc-400",
}

/** The bucket a path is listed under in the sidebar. */
export function topFolder(path: string): string {
  return path.split("/")[0] ?? OTHER_KIND
}
