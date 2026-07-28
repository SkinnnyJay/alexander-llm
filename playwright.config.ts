import path from "node:path"
import { fileURLToPath } from "node:url"
import { defineConfig, devices } from "@playwright/test"

const root = path.dirname(fileURLToPath(import.meta.url))
const defaultVault = path.join(root, "labwiki", "vault")

export default defineConfig({
  testDir: path.join(root, "e2e"),
  globalSetup: path.join(root, "e2e", "global-setup.ts"),
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  retries: process.env["CI"] ? 2 : 0,
  workers: process.env["CI"] ? 1 : undefined,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "pnpm exec next dev -H 127.0.0.1 -p 3000",
    cwd: path.join(root, "apps", "web"),
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env["CI"],
    timeout: 120_000,
    env: {
      ...process.env,
      VAULT_PATH: process.env["VAULT_PATH"] ?? defaultVault,
    },
  },
})
