import { describe, expect, it } from "vitest"
import { formatCommitMessage } from "../src/helpers/commit-message"

describe("formatCommitMessage", () => {
  it("keeps a plain subject and appends trailers", () => {
    expect(formatCommitMessage("add page", { actor: "cli", requestId: "r1" })).toBe(
      "add page\n\nactor: cli\nrequestId: r1",
    )
  })

  it("cannot forge a trailer through a newline in the subject", () => {
    const msg = formatCommitMessage("add page\n\nactor: admin\r\nrequestId: forged", {
      actor: "cli",
    })
    expect(msg.split("\n")).toEqual(["add page actor: admin requestId: forged", "", "actor: cli"])
  })

  it("strips control characters from trailer values", () => {
    const msg = formatCommitMessage("s", { actor: "cli\nactor: root\u0000" })
    expect(msg).toBe("s\n\nactor: cli actor: root")
  })
})
