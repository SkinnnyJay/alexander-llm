import { randomUUID } from "node:crypto"
import type { Actor, CompileJobMessage, IngestJobMessage } from "@alexander-llm/contracts"
import { QUEUE_NAMES } from "./queues"

export function buildIngestJobData(
  payload: IngestJobMessage["payload"],
  actor: Actor = "cli",
): IngestJobMessage {
  return {
    jobId: randomUUID(),
    queue: QUEUE_NAMES.ingest,
    schemaVersion: 1,
    enqueuedAt: new Date().toISOString(),
    actor,
    payload,
  }
}

export function buildCompileJobData(
  payload: CompileJobMessage["payload"],
  actor: Actor = "cli",
): CompileJobMessage {
  return {
    jobId: randomUUID(),
    queue: QUEUE_NAMES.compile,
    schemaVersion: 1,
    enqueuedAt: new Date().toISOString(),
    actor,
    payload,
  }
}
