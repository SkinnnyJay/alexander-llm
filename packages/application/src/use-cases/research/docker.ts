import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { type AppError, createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { RUNNER_DEFAULT_TIMEOUT_MS } from "../../constants"
import type { RunnerPort } from "../../ports"

const execFileAsync = promisify(execFile)

const MAX_OUTPUT_MIB = 32
const BYTES_PER_MIB = 1_048_576
const MAX_OUTPUT_BYTES = MAX_OUTPUT_MIB * BYTES_PER_MIB
const STDERR_IN_MESSAGE_CHARS = 2000
const STDOUT_IN_CONTEXT_CHARS = 4000
const MS_PER_SECOND = 1000
const WORKDIR = "/work"

export interface Workspace {
  host: string
  image: string
  writable: boolean
}

export function dockerCommand(workspace: Workspace, command: string[]): string[] {
  const mount = `${workspace.host}:${WORKDIR}${workspace.writable ? "" : ":ro"}`
  return ["docker", "run", "--rm", "-v", mount, "-w", WORKDIR, workspace.image, ...command]
}

export async function execDocker(
  command: string[],
  runner: RunnerPort | undefined,
): Promise<{ stdout: string; stderr: string }> {
  if (runner) return runner.exec(command, RUNNER_DEFAULT_TIMEOUT_MS)
  const [file = "", ...args] = command
  const result = await execFileAsync(file, args, {
    maxBuffer: MAX_OUTPUT_BYTES,
    timeout: RUNNER_DEFAULT_TIMEOUT_MS,
    env: { ...process.env, CI: process.env.CI ?? "" },
  })
  return { stdout: result.stdout?.toString() ?? "", stderr: result.stderr?.toString() ?? "" }
}

export function dockerFailure(e: unknown): AppError {
  const failure = e as { stdout?: Buffer; stderr?: Buffer; message?: string; killed?: boolean }
  const stdout = failure.stdout?.toString() ?? ""
  const stderr = failure.stderr?.toString() ?? ""
  const message = failure.killed
    ? `Docker run timed out after ${RUNNER_DEFAULT_TIMEOUT_MS / MS_PER_SECOND}s`
    : `Docker run failed: ${failure.message ?? String(e)}\n${stderr.slice(0, STDERR_IN_MESSAGE_CHARS)}`
  const context = { stdout: stdout.slice(0, STDOUT_IN_CONTEXT_CHARS) }
  return createError(ErrorCodes.COMPILE_FAILED, ErrorKinds.infra, message, context, e)
}
