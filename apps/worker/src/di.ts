import { dirname } from "node:path"
import { findConfigPath, loadCompendiumConfig, resolveVaultPath } from "@alexander-llm/config"
import { Intake } from "@alexander-llm/intake"
import { type CompileContext, Processing } from "@alexander-llm/processing"
import { ensureVaultReady, GitVault } from "@alexander-llm/vault"

export async function buildPorts() {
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
