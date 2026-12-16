import { DEFAULT_VAULT_PATH } from "../constants"
import { type Check, Status } from "./doctor/check"
import { checkMarkitdown } from "./doctor/markitdown"
import { checkEnv, checkLlmConsistency, checkVault } from "./doctor/project"
import { checkRedis, checkVaultRemote } from "./doctor/services"
import { checkDocker, checkGit, checkNode, checkPnpm } from "./doctor/tools"

export type { Check, CheckStatus } from "./doctor/check"
export { runDoctorFix } from "./doctor/fix"
export { printDoctorReport } from "./doctor/print"

export interface DoctorReport {
  timestamp: string
  platform: string
  checks: Check[]
  critical: boolean
}

export async function runDoctorChecks(root: string): Promise<DoctorReport> {
  const vaultPath = process.env.VAULT_PATH ?? DEFAULT_VAULT_PATH

  const checks: Check[] = [
    checkNode(),
    checkPnpm(),
    checkGit(),
    checkVault(vaultPath),
    checkEnv(root),
    checkLlmConsistency(),
    checkMarkitdown(root),
    checkDocker(),
    await checkRedis(),
    checkVaultRemote(),
  ]

  return {
    timestamp: new Date().toISOString(),
    platform: `${process.platform} ${process.arch}`,
    checks,
    critical: checks.some((c) => c.status === Status.fail),
  }
}
