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

export function createIngestQueue(redisUrl: string) {
  const url = new URL(redisUrl)
  return new Queue<IngestJobMessage>(QUEUE_NAMES.ingest, {
    connection: {
      host: url.hostname,
      port: Number(url.port) || 6379,
      ...(url.password ? { password: url.password } : {}),
    },
    defaultJobOptions: DEFAULT_JOB_OPTIONS,
  })
}

export function createCompileQueue(redisUrl: string) {
  const url = new URL(redisUrl)
  return new Queue<CompileJobMessage>(QUEUE_NAMES.compile, {
    connection: {
      host: url.hostname,
      port: Number(url.port) || 6379,
      ...(url.password ? { password: url.password } : {}),
    },
    defaultJobOptions: DEFAULT_JOB_OPTIONS,
  })
}
