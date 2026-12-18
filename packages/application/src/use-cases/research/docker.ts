import { type AppError, createError, ErrorCodes, ErrorKinds } from "@alexander-llm/errors"
import { RUNNER_DEFAULT_TIMEOUT_MS } from "../../constants"
import { execRunner } from "../../exec-runner"
import type { RunnerPort } from "../../ports"

const STDERR_IN_MESSAGE_CHARS = 2000
const STDOUT_IN_CONTEXT_CHARS = 4000
const MS_PER_SECOND = 1000
const WORKDIR = "/work"

export interface ContainerLimits {
  network: boolean
  memory: string
  pidsLimit: number
}

export interface Workspace {
  host: string
  image: string
  writable: boolean
  limits: ContainerLimits
}

/**
 * Builds the `docker run` argv. Containers get no network, a memory and process cap, no
 * capabilities and no privilege escalation; `limits.network` is the explicit opt-in.
 */
export function dockerCommand(workspace: Workspace, command: string[]): string[] {
  const { limits } = workspace
  const mount = `${workspace.host}:${WORKDIR}${workspace.writable ? "" : ":ro"}`
  return [
    "docker",
    "run",
    "--rm",
    ...(limits.network ? [] : ["--network", "none"]),
    "--memory",
    limits.memory,
    "--pids-limit",
    String(limits.pidsLimit),
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "-v",
    mount,
    "-w",
    WORKDIR,
    workspace.image,
    ...command,
  ]
}

export function execDocker(command: string[], runner: RunnerPort | undefined) {
  return (runner ?? execRunner).exec(command, RUNNER_DEFAULT_TIMEOUT_MS)
}

export const NETWORK_HINT =
  "The container ran with no network. If this step needs network access, set `network: true` in research.yaml (see docs/labwiki.md)."

const NETWORK_FAILURE = /network|resolve|getaddrinfo|unreachable|ENOTFOUND|connection/i

/** execFile's message embeds the full argv, which includes the host path: keep the code only. */
function failureReason(failure: { message?: string; code?: unknown }, e: unknown): string {
  const text = failure.message ?? String(e)
  return text.startsWith("Command failed:") ? `exit code ${failure.code ?? "unknown"}` : text
}

export function dockerFailure(e: unknown, limits?: ContainerLimits): AppError {
  const failure = e as {
    stdout?: Buffer
    stderr?: Buffer
    message?: string
    killed?: boolean
    code?: unknown
  }
  const stdout = failure.stdout?.toString() ?? ""
  const stderr = failure.stderr?.toString() ?? ""
  const hint = limits?.network === false && NETWORK_FAILURE.test(stderr) ? `\n${NETWORK_HINT}` : ""
  const message = failure.killed
    ? `Docker run timed out after ${RUNNER_DEFAULT_TIMEOUT_MS / MS_PER_SECOND}s`
    : `Docker run failed: ${failureReason(failure, e)}\n${stderr.slice(0, STDERR_IN_MESSAGE_CHARS)}${hint}`
  const context = { stdout: stdout.slice(0, STDOUT_IN_CONTEXT_CHARS) }
  return createError(
    ErrorCodes.COMPILE_FAILED,
    ErrorKinds.infra,
    message,
    context,
    failureReason(failure, e),
  )
}
