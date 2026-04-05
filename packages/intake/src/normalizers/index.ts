import { normalizeUrl } from "./url"

export async function normalize(uri: string): Promise<string> {
  if (uri.startsWith("http://") || uri.startsWith("https://")) {
    return normalizeUrl(uri)
  }
  throw new Error(`No normalizer for URI scheme: ${uri}`)
}
