import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { RUNNER_DEFAULT_TIMEOUT_MS } from "./constants"
import type { RunnerPort } from "./ports"

const execFileAsync = promisify(execFile)

const MAX_OUTPUT_MIB = 32
const BYTES_PER_MIB = 1_048_576

/** Runs a command directly on this machine, without a shell. */
export const execRunner: RunnerPort = {
  exec: async (command, timeoutMs = RUNNER_DEFAULT_TIMEOUT_MS) => {
    const [file = "", ...args] = command
    const result = await execFileAsync(file, args, {
      maxBuffer: MAX_OUTPUT_MIB * BYTES_PER_MIB,
      timeout: timeoutMs,
      env: { ...process.env, CI: process.env.CI ?? "" },
    })
    return { stdout: result.stdout?.toString() ?? "", stderr: result.stderr?.toString() ?? "" }
  },
}
