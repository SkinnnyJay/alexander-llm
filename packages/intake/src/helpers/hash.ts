import { createHash } from "node:crypto"
import { UTF8 } from "../constants"

export function sha256(content: string): string {
  return createHash("sha256").update(content, UTF8).digest("hex")
}
