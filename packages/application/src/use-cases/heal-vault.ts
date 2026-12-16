import { randomUUID } from "node:crypto"
import { ServiceInputSchema, ServiceOutputSchema } from "@alexander-llm/contracts"
import { z } from "zod"
import { assertActor } from "../policy"
import type { VaultPort } from "../ports"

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

export async function healVault(
  input: HealVaultInput,
  ports: { vault: VaultPort },
): Promise<HealVaultOutput> {
  const start = Date.now()
  assertActor(input.actor)

  const repairs: Array<{ file: string; action: string }> = []
  const alreadyOk: string[] = []

  for (const file of SKELETON_FILES) {
    const res = await ports.vault.readPage({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: { pageId: file.vaultPath, vaultPath: file.vaultPath },
    })

    if (res.ok) {
      alreadyOk.push(file.vaultPath)
      continue
    }

    const wr = await ports.vault.writeRaw({
      requestId: randomUUID(),
      requestedAt: new Date().toISOString(),
      actor: input.actor,
      payload: {
        content: file.defaultContent,
        contentHash: `heal_${file.vaultPath}`,
        sourceId: file.vaultPath.replace(/\//g, "_"),
        uri: `system://heal/${file.vaultPath}`,
        message: `system.heal: restore ${file.vaultPath}`,
        branch: "main",
      },
    })

    if (wr.ok) {
      repairs.push({ file: file.vaultPath, action: "created" })
    } else {
      repairs.push({ file: file.vaultPath, action: `failed: ${wr.error.message}` })
    }
  }

  return {
    ok: true,
    data: { repairs, alreadyOk },
    requestId: input.requestId,
    respondedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
  }
}
