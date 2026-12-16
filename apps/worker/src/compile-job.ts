import { randomUUID } from "node:crypto"
import { compilePage } from "@alexander-llm/application"
import { ActorSchema, CompileJobMessageSchema } from "@alexander-llm/contracts"
import type { createLogger } from "@alexander-llm/logging"
import type { Job } from "bullmq"
import type { buildPorts } from "./di"

export interface JobContext {
  logger: ReturnType<typeof createLogger>
  ports: Awaited<ReturnType<typeof buildPorts>>
}

function parseJob(job: Job, { logger }: JobContext) {
  const parsed = CompileJobMessageSchema.safeParse(job.data)
  if (!parsed.success) {
    logger.error({ jobId: job.id, errors: parsed.error.issues }, "Invalid compile job payload")
    throw new Error(`Invalid job payload: ${parsed.error.message}`)
  }
  return parsed.data
}

export async function runCompileJob(job: Job, context: JobContext) {
  const { logger, ports } = context
  const msg = parseJob(job, context)
  const { sourceId, pageKind, branch } = msg.payload
  logger.info({ jobId: msg.jobId, sourceId }, "Processing compile job")

  const result = await compilePage(
    {
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: ActorSchema.enum.worker,
      payload: { sourceId, pageKind, branch },
    },
    { vault: ports.vault, processing: ports.processing },
  )

  if (!result.ok) {
    logger.error({ jobId: msg.jobId, error: result.error.message }, "Compile job failed")
    throw new Error(result.error.message)
  }

  logger.info(
    { jobId: msg.jobId, pageId: result.data.pageId, vaultPath: result.data.vaultPath },
    "Compile job completed",
  )
  return result.data
}
