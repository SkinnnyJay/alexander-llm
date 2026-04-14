/**
 * Prefer raw gist content when user pastes the HTML gist URL.
 */
export function toRawGistUrl(url: string): string {
  try {
    const u = new URL(url)
    if (u.hostname !== "gist.github.com") return url
    const parts = u.pathname.split("/").filter(Boolean)
    if (parts.length < 2) return url
    const [user, gistId] = parts
    return `https://gist.githubusercontent.com/${user}/${gistId}/raw`
  } catch {
    return url
  }
}
