import { createLogger } from "@alexander-llm/logging"
import { QUEUE_NAMES, redactRedisUrl, redisConnection } from "@alexander-llm/workers"
import { Worker } from "bullmq"
import { config as loadDotenv } from "dotenv"
import { runCompileJob } from "./compile-job"
import { buildPorts } from "./di"

loadDotenv({ quiet: true })
loadDotenv({ path: ".env.local", override: true, quiet: true })

const logger = createLogger("worker")

async function main() {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) {
    logger.error("REDIS_URL is required to start the worker")
    process.exit(1)
  }

  const connection = redisConnection(redisUrl)
  const context = { logger, ports: await buildPorts() }

  const compileWorker = new Worker(QUEUE_NAMES.compile, (job) => runCompileJob(job, context), {
    connection,
    concurrency: 1,
  })

  reportAndShutdownOnSignal(compileWorker)
  logger.info({ queue: QUEUE_NAMES.compile, redis: redactRedisUrl(redisUrl) }, "Worker started")
}

function reportAndShutdownOnSignal(compileWorker: Worker): void {
  compileWorker.on("failed", (job, err) => {
    logger.error({ jobId: job?.id, err: err.message, attempts: job?.attemptsMade }, "Job failed")
  })

  compileWorker.on("error", (err) => {
    logger.error({ err: err.message }, "Worker error")
  })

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
