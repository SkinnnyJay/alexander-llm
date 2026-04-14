import { appendFileSync, mkdirSync } from "fs"
import { dirname, join } from "path"

const REL = "system/policy-audit.jsonl"

export function appendPolicyAuditLine(vaultPath: string, record: Record<string, unknown>): void {
  const full = join(vaultPath, REL)
  mkdirSync(dirname(full), { recursive: true })
  appendFileSync(full, `${JSON.stringify({ ...record, ts: new Date().toISOString() })}\n`, "utf-8")
}
