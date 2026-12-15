import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

describe("application dependency boundary", () => {
  it("does not depend on retrieval infrastructure", () => {
    const packageJson = JSON.parse(
      readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf-8"),
    ) as { dependencies: Record<string, string> }

    expect(packageJson.dependencies).not.toHaveProperty("@alexander-llm/retrieval")
    expect(packageJson.dependencies).not.toHaveProperty("@alexander-llm/logging")
  })
})
