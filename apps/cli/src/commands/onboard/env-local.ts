import { appendFileSync, chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs"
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

const PRIVATE_FILE_MODE = 0o600

/** Sets a key in `.env.local`, which holds API keys, so only the owner can read it. */
export function writeEnvLocalKey(root: string, key: string, value: string): void {
  const p = join(root, ENV_LOCAL_FILE)
  setKey(p, key, value)
  chmodSync(p, PRIVATE_FILE_MODE)
}

function setKey(p: string, key: string, value: string): void {
  if (existsSync(p)) {
    const content = readFileSync(p, UTF8)
    const re = new RegExp(`^${key}=.*$`, "m")
    if (re.test(content)) {
      writeFileSync(p, content.replace(re, `${key}=${value}`), UTF8)
      return
    }
  }
  appendFileSync(p, `${key}=${value}\n`, { mode: PRIVATE_FILE_MODE })
}
