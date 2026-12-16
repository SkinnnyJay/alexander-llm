import { appendFileSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"

import { UTF8 } from "../constants"

const REL = "system/policy-audit.jsonl"

export function appendPolicyAuditLine(vaultPath: string, record: Record<string, unknown>): void {
  const full = join(vaultPath, REL)
  mkdirSync(dirname(full), { recursive: true })
  appendFileSync(full, `${JSON.stringify({ ...record, ts: new Date().toISOString() })}\n`, UTF8)
}
