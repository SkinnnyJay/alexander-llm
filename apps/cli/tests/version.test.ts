import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const BIN = fileURLToPath(new URL("../bin/compendium.cjs", import.meta.url))
const ROOT_PKG = fileURLToPath(new URL("../../../package.json", import.meta.url))

describe("compendium --version", () => {
  it("reports the release version from package.json", () => {
    const { version } = JSON.parse(readFileSync(ROOT_PKG, "utf-8")) as { version: string }
    expect(execFileSync(process.execPath, [BIN, "--version"], { encoding: "utf-8" }).trim()).toBe(
      version,
    )
  }, 30_000)
})
