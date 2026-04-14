import { describe, it, expect } from "vitest"
import {
  meaningfulAlphanumericCount,
  PDF_LOW_TEXT_THRESHOLD,
  stripPageLabelNoise,
} from "../src/normalizers/pdf-extract"

describe("meaningfulAlphanumericCount", () => {
  it("ignores -- N of M -- footer lines when scoring", () => {
    const junk = ["-- 1 of 36 --", "", "-- 2 of 36 --", "   ", "-- 3 of 36 --"].join("\n")
    expect(meaningfulAlphanumericCount(junk)).toBe(0)
  })

  it("counts letters and digits in real sentences", () => {
    const t = "The quick brown fox jumps over the lazy dog in 1903."
    expect(meaningfulAlphanumericCount(t)).toBeGreaterThan(40)
  })

  it("threshold constant is documented for scan detection", () => {
    expect(PDF_LOW_TEXT_THRESHOLD).toBe(250)
  })
})

describe("stripPageLabelNoise", () => {
  it("removes -- N of M -- lines and trims", () => {
    const raw = ["-- 1 of 74 --", "", "Real paragraph here.", "", "-- 2 of 74 --"].join("\n")
    expect(stripPageLabelNoise(raw)).toBe("Real paragraph here.")
  })
})
