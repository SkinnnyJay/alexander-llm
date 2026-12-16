import { dirname, resolve } from "node:path"
import { findConfigPath } from "./load-config"

/**
 * Default vault directory under the **monorepo root** (same as `scripts/setup-vault.ts` when run from root).
 * Resolved with `resolve(repoRoot, DEFAULT_VAULT_DIR_NAME)` when `VAULT_PATH` is unset.
 */
export const DEFAULT_VAULT_DIR_NAME = "labwiki/vault"

/**
 * Resolved absolute path to the vault git root.
 *
 * - If `VAULT_PATH` is set and non-empty: `resolve(cwd, VAULT_PATH)` (absolute env paths work as usual).
 * - Otherwise: `resolve(<repoRoot>, labwiki/vault)` where `repoRoot` is the directory containing
 *   `compendium.config.yaml` (walks up from `cwd`). Falls back to `cwd` if no config is found.
 *
 * This keeps `pnpm dev` (cwd `apps/web`) pointing at the repo’s `labwiki/vault`, not `apps/web/labwiki/vault`.
 */
export function resolveVaultPath(cwd: string = process.cwd()): string {
  const raw = process.env.VAULT_PATH
  if (raw !== undefined && raw.trim() !== "") {
    return resolve(cwd, raw)
  }
  const cfg = findConfigPath(cwd)
  const repoRoot = cfg ? dirname(cfg) : cwd
  return resolve(repoRoot, DEFAULT_VAULT_DIR_NAME)
}
