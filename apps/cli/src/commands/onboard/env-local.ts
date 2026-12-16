import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { ENV_LOCAL_FILE, UTF8 } from "../../constants"

export function readEnvLocal(root: string): Record<string, string> {
  const p = join(root, ENV_LOCAL_FILE)
  if (!existsSync(p)) return {}
  const result: Record<string, string> = {}
  for (const line of readFileSync(p, UTF8).split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    const [, key, value] = m ?? []
    if (key) result[key] = value ?? ""
  }
  return result
}

export function writeEnvLocalKey(root: string, key: string, value: string): void {
  const p = join(root, ENV_LOCAL_FILE)
  if (existsSync(p)) {
    const content = readFileSync(p, UTF8)
    const re = new RegExp(`^${key}=.*$`, "m")
    if (re.test(content)) {
      writeFileSync(p, content.replace(re, `${key}=${value}`), UTF8)
      return
    }
  }
  appendFileSync(p, `${key}=${value}\n`)
}
