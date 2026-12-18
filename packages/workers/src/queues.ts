import type { CompileJobMessage, IngestJobMessage } from "@alexander-llm/contracts"
import { Queue } from "bullmq"

export const QUEUE_NAMES = {
  ingest: "compendium:ingest",
  compile: "compendium:compile",
} as const

export const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 1000 },
  removeOnFail: { count: 100 },
}

export function redactRedisUrl(redisUrl: string): string {
  try {
    const u = new URL(redisUrl)
    if (u.password) u.password = "***"
    return u.toString()
  } catch {
    return redisUrl.replace(/:([^@]+)@/, ":***@")
  }
}

const DEFAULT_REDIS_PORT = 6379

export function redisConnection(redisUrl: string) {
  const url = new URL(redisUrl)
  return {
    host: url.hostname,
    port: Number(url.port) || DEFAULT_REDIS_PORT,
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    ...(url.protocol === "rediss:" ? { tls: {} } : {}),
  }
}

function queueOptions(redisUrl: string) {
  return { connection: redisConnection(redisUrl), defaultJobOptions: DEFAULT_JOB_OPTIONS }
}

export function createIngestQueue(redisUrl: string) {
  return new Queue<IngestJobMessage>(QUEUE_NAMES.ingest, queueOptions(redisUrl))
}

export function createCompileQueue(redisUrl: string) {
  return new Queue<CompileJobMessage>(QUEUE_NAMES.compile, queueOptions(redisUrl))
}
