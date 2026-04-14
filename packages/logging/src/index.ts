import pino from "pino"

export type Logger = pino.Logger

const redactPaths = [
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "req.headers.authorization",
  "*.apiKey",
  "*.token",
]

export function createLogger(name = "compendium"): Logger {
  const level = process.env["LOG_LEVEL"] ?? "info"
  const isDev = process.env["NODE_ENV"] !== "production"
  const usePretty =
    isDev && typeof process.stdout.isTTY === "boolean" && process.stdout.isTTY

  const opts: pino.LoggerOptions = {
    name,
    level,
    redact: { paths: redactPaths, censor: "[REDACTED]" },
  }

  if (usePretty) {
    opts.transport = {
      target: "pino-pretty",
      options: { colorize: true, translateTime: "SYS:standard" },
    }
  }

  return pino(opts)
}
