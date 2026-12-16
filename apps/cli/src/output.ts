import { randomUUID } from "node:crypto"
import chalk from "chalk"
import type { z } from "zod"
import { CLI_ACTOR } from "./constants"

export function cliRequest<T>(payload: T) {
  return {
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor: CLI_ACTOR,
    payload,
  }
}

export function fail(message: string): never {
  console.error(chalk.red(message))
  process.exit(1)
}

/** Exits with the error message when a use case failed. */
export function unwrap<R extends { ok: boolean }>(response: R): Extract<R, { ok: true }> {
  if (!response.ok) fail((response as unknown as { error: { message: string } }).error.message)
  return response as Extract<R, { ok: true }>
}

export function printZodError(cmd: string, err: z.ZodError): void {
  console.error(chalk.red(`${cmd}: validation failed`))
  console.error(chalk.dim(JSON.stringify(err.flatten(), null, 2)))
}
