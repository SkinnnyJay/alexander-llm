const FILE_PARAM = "file"

export function vaultFileHref(path: string): string {
  return `/vault?${new URLSearchParams({ [FILE_PARAM]: path })}`
}

export function requestedVaultFile(search: string): string | null {
  return new URLSearchParams(search).get(FILE_PARAM)
}

/** Picks the file to open: the requested one, else the previous one, else the first. */
export function initialSelection(
  paths: string[],
  requested: string | null,
  previous: string | null,
): string | null {
  for (const candidate of [requested, previous]) {
    if (candidate && paths.includes(candidate)) return candidate
  }
  return paths[0] ?? null
}
