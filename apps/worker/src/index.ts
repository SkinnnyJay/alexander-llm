import { config as loadDotenv } from "dotenv"
import { randomUUID } from "crypto"
import { Worker } from "bullmq"
import { createLogger } from "@alexander-llm/logging"
import { compilePage } from "@alexander-llm/application"
import { CompileJobMessageSchema } from "@alexander-llm/contracts"
import { QUEUE_NAMES, redactRedisUrl } from "@alexander-llm/workers"
import { buildPorts } from "./di"

loadDotenv({ quiet: true })
loadDotenv({ path: ".env.local", override: true, quiet: true })

const logger = createLogger("worker")

async function main() {
  const redisUrl = process.env["REDIS_URL"]
  if (!redisUrl) {
    logger.error("REDIS_URL is required to start the worker")
    process.exit(1)
  }

  const url = new URL(redisUrl)
  const connection = {
    host: url.hostname,
    port: Number(url.port) || 6379,
    ...(url.password ? { password: url.password } : {}),
  }

  const ports = await buildPorts()

  const compileWorker = new Worker(
    QUEUE_NAMES.compile,
    async (job) => {
      const parsed = CompileJobMessageSchema.safeParse(job.data)
      if (!parsed.success) {
        logger.error({ jobId: job.id, errors: parsed.error.issues }, "Invalid compile job payload")
        throw new Error(`Invalid job payload: ${parsed.error.message}`)
      }

      const msg = parsed.data
      logger.info({ jobId: msg.jobId, sourceId: msg.payload.sourceId }, "Processing compile job")

      const result = await compilePage(
        {
          requestId: randomUUID(),
          requestedAt: new Date().toISOString(),
          actor: "worker",
          payload: {
            sourceId: msg.payload.sourceId,
            pageKind: msg.payload.pageKind,
            branch: msg.payload.branch,
            force: msg.payload.force,
          },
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
    },
    { connection, concurrency: 1 },
  )

  compileWorker.on("failed", (job, err) => {
    logger.error({ jobId: job?.id, err: err.message, attempts: job?.attemptsMade }, "Job failed")
  })

  compileWorker.on("error", (err) => {
    logger.error({ err: err.message }, "Worker error")
  })

  logger.info(
    { queue: QUEUE_NAMES.compile, redis: redactRedisUrl(redisUrl) },
    "Worker started",
  )

  const shutdown = async () => {
    logger.info("Shutting down worker…")
    await compileWorker.close()
    process.exit(0)
  }

  process.on("SIGINT", shutdown)
  process.on("SIGTERM", shutdown)
}

main().catch((e) => {
  logger.fatal({ err: e }, "worker startup fatal")
  process.exit(1)
})
