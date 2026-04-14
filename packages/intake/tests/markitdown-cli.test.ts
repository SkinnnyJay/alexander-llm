import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { buildMarkitdownArgs, markitdownDisabled } from "../src/normalizers/markitdown-cli"

describe("buildMarkitdownArgs", () => {
  const saved = process.env["COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT"]

  afterEach(() => {
    if (saved === undefined) delete process.env["COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT"]
    else process.env["COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT"] = saved
  })

  it("passes only the file path when doc intel endpoint is unset", () => {
    delete process.env["COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT"]
    expect(buildMarkitdownArgs("/tmp/a.pdf")).toEqual(["/tmp/a.pdf"])
  })

  it("adds -d -e when COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT is set", () => {
    process.env["COMPENDIUM_MARKITDOWN_DOC_INTEL_ENDPOINT"] = "https://example.cognitiveservices.azure.com/"
    expect(buildMarkitdownArgs("/tmp/a.pdf")).toEqual([
      "-d",
      "-e",
      "https://example.cognitiveservices.azure.com/",
      "/tmp/a.pdf",
    ])
  })
})

describe("markitdownDisabled", () => {
  afterEach(() => {
    delete process.env["COMPENDIUM_MARKITDOWN"]
  })

  it("is false by default", () => {
    delete process.env["COMPENDIUM_MARKITDOWN"]
    expect(markitdownDisabled()).toBe(false)
  })

  it("is true when COMPENDIUM_MARKITDOWN=0", () => {
    process.env["COMPENDIUM_MARKITDOWN"] = "0"
    expect(markitdownDisabled()).toBe(true)
  })
})
