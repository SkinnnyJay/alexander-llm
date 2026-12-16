import { describe, expect, it } from "vitest"
import { compileConceptPage } from "../src/compilers/concept"

describe("compileConceptPage", () => {
  it("passthrough without compile context uses raw content and title", async () => {
    const r = await compileConceptPage("# Alpha\n\nbody", "src_x")
    expect(r.mode).toBe("passthrough")
    expect(r.title).toBe("Alpha")
    expect(r.content).toContain("body")
  })

  it("passthrough falls back to sourceId when no H1", async () => {
    const r = await compileConceptPage("no heading", "src_y")
    expect(r.mode).toBe("passthrough")
    expect(r.title).toBe("src_y")
  })
})
