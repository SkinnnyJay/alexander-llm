import { dirname } from "path"
import { GitVault, ensureVaultReady } from "@alexander-llm/vault"
import { Intake } from "@alexander-llm/intake"
import { Processing, type CompileContext } from "@alexander-llm/processing"
import { createError } from "@alexander-llm/errors"
import { loadCompendiumConfig, findConfigPath, resolveVaultPath } from "@alexander-llm/config"
import type { CompendiumConfig } from "@alexander-llm/config"

export interface Ports {
  vault: GitVault
  intake: Intake
  processing: Processing
  config: CompendiumConfig
  repoRoot: string
  vaultPath: string
}

export async function buildPorts(): Promise<Ports> {
  const resolvedPath = await ensureVaultReady(resolveVaultPath())
  const cfgFile = findConfigPath(dirname(resolvedPath)) ?? findConfigPath(process.cwd())
  const repoRoot = cfgFile ? dirname(cfgFile) : process.cwd()
  const config = loadCompendiumConfig(repoRoot)
  const vault = new GitVault(resolvedPath)
  const intake = new Intake(vault)
  const compileCtx: CompileContext = { config, repoRoot }
  const processing = new Processing(vault, compileCtx)
  return { vault, intake, processing, config, repoRoot, vaultPath: resolvedPath }
}

export function diError(message: string): Error {
  return new Error(createError("INVALID_INPUT", "domain", message).message)
}
