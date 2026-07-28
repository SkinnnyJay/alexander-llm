import { execSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import path from "node:path"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

export default async function globalSetup(): Promise<void> {
  execSync("pnpm exec tsx scripts/setup-vault.ts", { cwd: root, stdio: "inherit", env: process.env })
}
