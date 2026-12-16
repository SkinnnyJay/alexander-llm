import { type AppError, createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { RUNNER_DEFAULT_TIMEOUT_MS } from "../../constants"
import { execRunner } from "../../exec-runner"
import type { RunnerPort } from "../../ports"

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

export function execDocker(command: string[], runner: RunnerPort | undefined) {
  return (runner ?? execRunner).exec(command, RUNNER_DEFAULT_TIMEOUT_MS)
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
