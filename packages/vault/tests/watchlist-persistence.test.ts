import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { GitVault } from "../src/git-vault"
import { makeTempGitRepo, type TempGitRepo } from "../src/test-utils/make-temp-git-repo"
import { listWatchlists, upsertWatchlist } from "@alexander-llm/application"

const REQUEST_ID = "00000000-0000-0000-0000-000000000000"
const REQUESTED_AT = "2026-08-03T00:00:00.000Z"

describe("watchlist persistence", () => {
  let repo: TempGitRepo
  let vault: GitVault

  beforeEach(async () => {
    repo = await makeTempGitRepo("watchlist-persistence-")
    vault = new GitVault(repo.dir)
  })

  afterEach(() => {
    repo.cleanup()
  })

  it("lists a watchlist after writing it to a real vault", async () => {
    const upserted = await upsertWatchlist(
      {
        requestId: REQUEST_ID,
        requestedAt: REQUESTED_AT,
        actor: "cli",
        payload: { name: "AI news", queries: ["models"] },
      },
      { vault },
    )

    expect(upserted.ok).toBe(true)

    const listed = await listWatchlists(
      { requestId: REQUEST_ID, requestedAt: REQUESTED_AT, actor: "cli", payload: {} },
      { vault: new GitVault(repo.dir) },
    )

    expect(listed).toMatchObject({
      ok: true,
      data: { watchlists: [expect.objectContaining({ name: "AI news", queries: ["models"] })] },
    })
  })
})
