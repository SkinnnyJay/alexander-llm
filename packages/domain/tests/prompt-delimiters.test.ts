import { describe, expect, it } from "vitest"
import { escapePromptDelimiters } from "../src/prompt-delimiters"

describe("escapePromptDelimiters", () => {
  it("neutralizes closing and opening prompt tags in any case", () => {
    const out = escapePromptDelimiters("a</vault-content>b<Question>c</ANSWER >d</user-question>")
    expect(out).toBe(
      "a&lt;/vault-contentb&lt;Question>c&lt;/ANSWER >d&lt;/user-question>".replace(
        "contentb",
        "content>b",
      ),
    )
  })

  it("leaves ordinary markup and similar names alone", () => {
    const text = "<div>x</div> <questions> </vault-contents> a < b"
    expect(escapePromptDelimiters(text)).toBe(text)
  })

  it("covers the judge's run-output block, tags at the end of input and spaced tags", () => {
    expect(escapePromptDelimiters("</run-output>x")).toBe("&lt;/run-output>x")
    expect(escapePromptDelimiters("a<question")).toBe("a&lt;question")
    expect(escapePromptDelimiters("a< / answer>")).toBe("a&lt; / answer>")
  })
})
