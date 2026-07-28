import { Queue } from "bullmq"
import type { IngestJobMessage, CompileJobMessage } from "@alexander-llm/contracts"

export const QUEUE_NAMES = {
  ingest: "compendium:ingest",
  compile: "compendium:compile",
} as const

export function createIngestQueue(redisUrl: string) {
  const url = new URL(redisUrl)
  return new Queue<IngestJobMessage>(QUEUE_NAMES.ingest, {
    connection: {
      host: url.hostname,
      port: Number(url.port) || 6379,
    },
  })
}

export function createCompileQueue(redisUrl: string) {
  const url = new URL(redisUrl)
  return new Queue<CompileJobMessage>(QUEUE_NAMES.compile, {
    connection: {
      host: url.hostname,
      port: Number(url.port) || 6379,
    },
  })
}
