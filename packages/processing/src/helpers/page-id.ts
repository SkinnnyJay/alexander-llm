import { createHash } from "crypto"

export function generatePageId(pageKind: string, title: string, sourceIds: string[]): string {
  const input = pageKind + title + sourceIds.join(",")
  return "pg_" + createHash("sha256").update(input).digest("hex").slice(0, 12)
}
