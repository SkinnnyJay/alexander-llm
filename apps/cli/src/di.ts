import { GitVault } from "@alexander-llm/vault"
import { Intake } from "@alexander-llm/intake"
import { Processing } from "@alexander-llm/processing"
import { createError } from "@alexander-llm/errors"

export interface Ports {
  vault: GitVault
  intake: Intake
  processing: Processing
}

export function buildPorts(): Ports {
  const vaultPath = process.env["VAULT_PATH"]
  if (!vaultPath) {
    throw new Error(createError("VAULT_NOT_INITIALIZED", "infra", "VAULT_PATH env var not set").message)
  }

  const vault = new GitVault(vaultPath)
  const intake = new Intake(vault)
  const processing = new Processing(vault)

  return { vault, intake, processing }
}
