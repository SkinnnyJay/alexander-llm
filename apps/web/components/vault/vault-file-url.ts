export function vaultFileUrl(path: string): string {
  return `/api/vault-file?path=${encodeURIComponent(path)}`
}
