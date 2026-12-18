import { afterEach, describe, expect, it, vi } from "vitest"
import { lowTextNotice } from "../src/normalizers/pdf-hints"

describe("lowTextNotice", () => {
  afterEach(() => vi.unstubAllEnvs())

  it("points to .env.local when OCR is off", () => {
    vi.stubEnv("COMPENDIUM_PDF_OCR", "")
    const notice = lowTextNotice("pdf-parse")
    expect(notice).toContain("`.env.local`")
    expect(notice).toContain("COMPENDIUM_PDF_OCR=1")
    expect(notice).not.toMatch(/\*\*|—/)
  })
})
