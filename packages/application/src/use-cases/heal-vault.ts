import { randomUUID } from "node:crypto"
import {
  type Actor,
  DEFAULT_BRANCH,
  ServiceInputSchema,
  ServiceOutputSchema,
} from "@alexander-llm/contracts"
import { z } from "zod"
import { assertActor } from "../policy"
import type { VaultPort } from "../ports"
import { okResponse } from "../respond"

export const HealVaultInputSchema = ServiceInputSchema(z.object({}))
export const HealVaultOutputSchema = ServiceOutputSchema(
  z.object({
    repairs: z.array(z.object({ file: z.string(), action: z.string() })),
    alreadyOk: z.array(z.string()),
  }),
)

export type HealVaultInput = z.infer<typeof HealVaultInputSchema>
export type HealVaultOutput = z.infer<typeof HealVaultOutputSchema>

interface SkeletonFile {
  vaultPath: string
  defaultContent: string
}

const SKELETON_FILES: SkeletonFile[] = [
  { vaultPath: "system/index.md", defaultContent: "# Index\n\n_No pages yet._\n" },
  { vaultPath: "system/log.md", defaultContent: "# Log\n\n_No entries yet._\n" },
  { vaultPath: "system/journal.jsonl", defaultContent: "" },
  { vaultPath: "system/sources.json", defaultContent: "{}" },
]

/** Creates the skeleton file and reports what happened. */
async function restore(vault: VaultPort, actor: Actor, file: SkeletonFile): Promise<string> {
  const written = await vault.writeRaw({
    requestId: randomUUID(),
    requestedAt: new Date().toISOString(),
    actor,
    payload: {
      content: file.defaultContent,
      contentHash: `heal_${file.vaultPath}`,
      sourceId: file.vaultPath.replace(/\//g, "_"),
      uri: `system://heal/${file.vaultPath}`,
      message: `system.heal: restore ${file.vaultPath}`,
      branch: DEFAULT_BRANCH,
    },
  })
  return written.ok ? "created" : `failed: ${written.error.message}`
}

export async function healVault(
  input: HealVaultInput,
  ports: { vault: VaultPort },
): Promise<HealVaultOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const repairs: Array<{ file: string; action: string }> = []
  const alreadyOk: string[] = []

  for (const file of SKELETON_FILES) {
    const existing = await ports.vault.readPage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: { pageId: file.vaultPath, vaultPath: file.vaultPath },
    })

    if (existing.ok) {
      alreadyOk.push(file.vaultPath)
      continue
    }

    const action = await restore(ports.vault, input.actor, file)
    repairs.push({ file: file.vaultPath, action })
  }

  return okResponse(input, start, { repairs, alreadyOk })
}
