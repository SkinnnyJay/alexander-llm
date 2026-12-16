import { execSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

export default async function globalSetup(): Promise<void> {
  execSync("pnpm exec tsx scripts/setup-vault.ts", {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  })
}
