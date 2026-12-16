import type { VaultCommit } from "@alexander-llm/application"

const COMMIT_MARKER = "COMMIT"

/** `git log` format that parseGitLog reads back. */
export const GIT_LOG_FORMAT = `--pretty=format:${COMMIT_MARKER}%n%H%n%P%n%s%n%an%n%ai`

export function parseGitLog(raw: string): VaultCommit[] {
  const commits: VaultCommit[] = []
  const lines = raw.split("\n")
  let i = 0
  while (i < lines.length) {
    if (lines[i] !== COMMIT_MARKER) {
      i++
      continue
    }
    i++
    const sha = lines[i++]?.trim() ?? ""
    const parentsLine = lines[i++]?.trim() ?? ""
    const message = lines[i++] ?? ""
    const authorName = lines[i++]?.trim() ?? ""
    const authorDate = lines[i++]?.trim() ?? ""
    if (!sha) continue
    commits.push({
      sha,
      message,
      authorName,
      authorDate,
      parentShas: parentsLine ? parentsLine.split(/\s+/).filter(Boolean) : [],
    })
  }
  return commits
}
