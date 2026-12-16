import { execFileSync } from "node:child_process"
import { resolve } from "node:path"
import { DEFAULT_VAULT_PATH, UTF8 } from "../../constants"
import { type Check, passed, warned } from "./check"

const REDIS = "redis"
const VAULT_REMOTE = "vault-remote"
const DEFAULT_REDIS_PORT = 6379
const REDIS_TIMEOUT_MS = 2000
const START_REDIS_HINT = "Start Redis: docker compose --profile worker up redis -d"

async function probeRedis(host: string, port: number): Promise<Check> {
  const net = await import("node:net")
  return new Promise<Check>((resolve) => {
    const socket = net.createConnection({ host, port, timeout: REDIS_TIMEOUT_MS }, () => {
      socket.destroy()
      resolve(passed(REDIS, `Redis reachable at ${host}:${port}`))
    })
    const giveUp = (message: string) => {
      socket.destroy()
      resolve(warned(REDIS, message, START_REDIS_HINT))
    }
    socket.on("error", () => giveUp(`Redis unreachable at ${host}:${port} (workers will fail)`))
    socket.on("timeout", () => giveUp(`Redis timeout at ${host}:${port}`))
  })
}

export async function checkRedis(): Promise<Check> {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) return passed(REDIS, "REDIS_URL not set (sync-only mode — workers disabled)")
  try {
    const url = new URL(redisUrl)
    return await probeRedis(url.hostname || "localhost", Number(url.port) || DEFAULT_REDIS_PORT)
  } catch {
    return warned(
      REDIS,
      `Invalid REDIS_URL: ${redisUrl}`,
      "Set REDIS_URL=redis://localhost:6379 in .env",
    )
  }
}

export function checkVaultRemote(): Check {
  const resolved = resolve(process.env.VAULT_PATH ?? DEFAULT_VAULT_PATH)
  try {
    const result = execFileSync("git", ["-C", resolved, "remote"], {
      encoding: UTF8,
      stdio: "pipe",
    }).trim()
    if (!result) {
      return warned(
        VAULT_REMOTE,
        "No git remote configured for vault (no offsite backup)",
        `git -C ${resolved} remote add origin <url>  or use scripts/vault-backup.sh`,
      )
    }
    return passed(VAULT_REMOTE, `Remote(s): ${result.split("\n").join(", ")}`)
  } catch {
    return passed(VAULT_REMOTE, "vault remote check skipped (no .git)")
  }
}
