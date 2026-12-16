import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { AppendJournalInput, ServiceOutput } from "@alexander-llm/contracts"
import type { SimpleGit } from "simple-git"
import { SYSTEM_DIR, UTF8 } from "../constants"
import { writeFailed } from "../errors"
import { formatCommitMessage } from "../helpers/commit-message"
import { fail, ok } from "../respond"

export async function appendJournal(
  vaultPath: string,
  git: SimpleGit,
  input: AppendJournalInput,
): Promise<ServiceOutput<{ commitHash: string; entriesWritten: number }>> {
  try {
    const systemDir = join(vaultPath, SYSTEM_DIR)
    const jsonlPath = join(systemDir, "journal.jsonl")
    const logPath = join(systemDir, "log.md")

    mkdirSync(systemDir, { recursive: true })

    const flushAt = new Date().toISOString()
    const lines = input.payload.entries.map((e) => JSON.stringify({ ...e, committedAt: flushAt }))

    if (!existsSync(jsonlPath)) writeFileSync(jsonlPath, "")
    appendFileSync(jsonlPath, `${lines.join("\n")}\n`, UTF8)

    const logLines = input.payload.entries.map(
      (e) => `- **${e.eventKind}** \`${e.entityId}\` — ${e.summary} _(${e.occurredAt})_`,
    )
    if (!existsSync(logPath)) writeFileSync(logPath, "# Log\n\n")
    appendFileSync(logPath, `${logLines.join("\n")}\n`, UTF8)

    await git.add(["system/journal.jsonl", "system/log.md"])
    const subject =
      input.payload.message ?? `system.journal: ${input.payload.entries.length} event(s) flushed`
    const commitResult = await git.commit(formatCommitMessage(subject, { actor: input.actor }))

    return ok(input, {
      commitHash: commitResult.commit,
      entriesWritten: input.payload.entries.length,
    })
  } catch (err) {
    return fail(input, writeFailed(err))
  }
}
