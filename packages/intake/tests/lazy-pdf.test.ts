import { describe, it, expect, vi } from "vitest"

const loaded = vi.hoisted(() => ({ pdfParse: false }))
vi.mock("pdf-parse", () => {
  loaded.pdfParse = true
  return { PDFParse: class {} }
})

describe("intake import", () => {
  // The web dashboard imports Intake. pdf-parse needs a native canvas package that
  // the Next.js standalone output does not carry, so loading it eagerly breaks every API route.
  it("does not load pdf-parse until a PDF is extracted", async () => {
    await import("../src/index")
    expect(loaded.pdfParse).toBe(false)
  })
})
