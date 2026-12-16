import type { Actor, CompileJobMessage, IngestJobMessage } from "@alexander-llm/contracts"
import { randomUUID } from "crypto"

export function buildIngestJobData(
  payload: IngestJobMessage["payload"],
  actor: Actor = "cli",
): IngestJobMessage {
  return {
    jobId: randomUUID(),
    queue: "compendium:ingest",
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
    queue: "compendium:compile",
    schemaVersion: 1,
    enqueuedAt: new Date().toISOString(),
    actor,
    payload,
  }
}
