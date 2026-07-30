import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    restoreMocks: true,
    // Integration-style CLI tests hit real git + dynamic imports; 30s flakes under load.
    testTimeout: 60_000,
    exclude: ["**/dist/**", "**/node_modules/**"],
  },
})
