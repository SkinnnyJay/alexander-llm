import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { searchVault } from "../src/search"

const base = mkdtempSync(join(tmpdir(), "search-containment-"))
const vault = join(base, "vault")
mkdirSync(join(vault, "system"), { recursive: true })
mkdirSync(join(vault, "wiki"), { recursive: true })
writeFileSync(join(base, "outside.md"), "# Outside\nneedle")
writeFileSync(join(vault, "system", "index.md"), "- needle `../outside.md`\n")
symlinkSync(join(base, "outside.md"), join(vault, "wiki", "link.md"))
writeFileSync(join(vault, "wiki", "inside.md"), "# Inside\nneedle")

afterAll(() => rmSync(base, { recursive: true, force: true }))

describe("searchVault", () => {
  it("never returns files outside the vault", async () => {
    const hits = await searchVault(vault, "needle")
    expect(hits.map((h) => h.vaultPath)).toEqual(["wiki/inside.md"])
  })
})
