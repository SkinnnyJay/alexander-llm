import { chmodSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { writeEnvLocalKey } from "../../src/commands/onboard/env-local.js"
import { ENV_LOCAL_FILE } from "../../src/constants.js"

const PRIVATE_MODE = 0o600
let root = ""

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true })
})

const modeOf = (path: string) => statSync(path).mode & 0o777

describe("writeEnvLocalKey", () => {
  it("creates the file readable by the owner only", () => {
    root = mkdtempSync(join(tmpdir(), "env-local-"))
    writeEnvLocalKey(root, "OPENAI_API_KEY", "sk-test")
    expect(modeOf(join(root, ENV_LOCAL_FILE))).toBe(PRIVATE_MODE)
  })

  it("tightens a file that was already group or world readable", () => {
    root = mkdtempSync(join(tmpdir(), "env-local-"))
    const path = join(root, ENV_LOCAL_FILE)
    writeFileSync(path, "A=1\n")
    chmodSync(path, 0o644)
    writeEnvLocalKey(root, "A", "2")
    writeEnvLocalKey(root, "B", "3")
    expect(modeOf(path)).toBe(PRIVATE_MODE)
  })
})
