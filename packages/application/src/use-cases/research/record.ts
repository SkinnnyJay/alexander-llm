import { randomUUID } from "node:crypto"
import { type Actor, type ResearchConfig, VaultPageKindSchema } from "@alexander-llm/contracts"
import { buildFrontmatter, buildPageVaultPath, generatePageId } from "@alexander-llm/domain"
import type { VaultPort } from "../../ports"
import type { Judgement } from "./judge"

const LOG_TAIL_CHARS = 8000

export interface RunRecord {
  runId: string
  branch: string
  metric: number | null
  output: string
  config: ResearchConfig
  judgement: Judgement
  accepted: boolean
}

export interface RunPage {
  pageId: string
  vaultPath: string
  content: string
  now: string
}

function pageStatus(record: RunRecord): string {
  if (record.accepted) return "verified"
  return record.metric === null ? "draft" : "stale"
}

export function buildRunPage(record: RunRecord): RunPage {
  const { runId, branch, metric, config, judgement, output } = record
  const title = `Research run ${runId}`
  const kind = VaultPageKindSchema.enum.run
  const pageId = generatePageId(kind, title, [runId])
  const vaultPath = buildPageVaultPath(kind, pageId)
  const now = new Date().toISOString()
  const content = `${buildFrontmatter({
    id: pageId,
    kind,
    title,
    vaultPath,
    status: pageStatus(record),
    sourceIds: [],
    claimIds: [],
    backlinks: config.targetFiles,
    version: 1,
    createdAt: now,
    updatedAt: now,
  })}

# ${title}

- **Branch:** \`${branch}\`
- **Metric:** ${metric === null ? "(none)" : String(metric)}
- **Decision:** ${judgement.decision}
- **Rationale:** ${judgement.rationale}

## Command

\`${config.runCommand.join(" ")}\`

## Log tail

\`\`\`
${output.slice(-LOG_TAIL_CHARS)}
\`\`\`
`
  return { pageId, vaultPath, content, now }
}

export async function journalRun(
  vault: VaultPort,
  request: { actor: Actor; requestedAt: string },
  record: RunRecord,
  written: { page: RunPage; commitHash: string; appliedPatch: string[] | null },
): Promise<void> {
  const { runId, branch, metric, judgement } = record
  const { pageId, now } = written.page
  const shared = { entityId: pageId, committedAt: now, commitHash: written.commitHash }
  const entries = [
    {
      eventId: randomUUID(),
      eventKind: "labwiki.run",
      occurredAt: request.requestedAt,
      summary: `Research run ${runId}: ${judgement.decision}`,
      meta: { metric, branch } as Record<string, unknown>,
      ...shared,
    },
  ]
  if (written.appliedPatch) {
    entries.push({
      eventId: randomUUID(),
      eventKind: "labwiki.patch",
      occurredAt: now,
      summary: `Patch applied for run ${runId}`,
      meta: { patchCommand: written.appliedPatch.join(" ") },
      ...shared,
    })
  }
  await vault.appendJournal({
    requestId: randomUUID(),
    requestedAt: now,
    actor: request.actor,
    payload: { entries },
  })
}
