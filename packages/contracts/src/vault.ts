import { z } from "zod"
import { DEFAULT_BRANCH, VaultPageKindSchema } from "./constants"
import { ServiceInputSchema, ServiceOutputSchema } from "./envelope"
import { JournalEntrySchema } from "./journal"

export const ReadRawInputSchema = ServiceInputSchema(
  z.object({
    sourceId: z.string(),
  }),
)

export const ReadPageInputSchema = ServiceInputSchema(
  z.object({
    pageId: z.string(),
    vaultPath: z.string(),
  }),
)

export const WriteRawInputSchema = ServiceInputSchema(
  z.object({
    content: z.string(),
    contentHash: z.string(),
    sourceId: z.string(),
    uri: z.string(),
    message: z.string(),
    branch: z.string().default(DEFAULT_BRANCH),
  }),
)

export const WritePageInputSchema = ServiceInputSchema(
  z.object({
    pageId: z.string(),
    pageKind: VaultPageKindSchema,
    vaultPath: z.string(),
    content: z.string(),
    message: z.string(),
    branch: z.string().default(DEFAULT_BRANCH),
  }),
)

export const AppendJournalInputSchema = ServiceInputSchema(
  z.object({
    entries: z.array(JournalEntrySchema).min(1),
    message: z.string().optional(),
  }),
)

export const BranchInputSchema = ServiceInputSchema(
  z.object({
    name: z.string(),
    from: z.string().default(DEFAULT_BRANCH),
  }),
)

export const MergeInputSchema = ServiceInputSchema(
  z.object({
    from: z.string(),
    into: z.string(),
    message: z.string(),
  }),
)

export const DiffInputSchema = ServiceInputSchema(
  z.object({
    from: z.string(),
    to: z.string(),
  }),
)

export const FileDiffSchema = z.object({
  vaultPath: z.string(),
  status: z.enum(["added", "modified", "deleted", "renamed"]),
  additions: z.number(),
  deletions: z.number(),
  patch: z.string(),
  before: z.string().optional(),
  after: z.string().optional(),
})

export const DiffOutputSchema = ServiceOutputSchema(
  z.object({
    fromCommit: z.string(),
    toCommit: z.string(),
    files: z.array(FileDiffSchema),
    summary: z.object({
      filesChanged: z.number(),
      additions: z.number(),
      deletions: z.number(),
    }),
  }),
)

export type ReadRawInput = z.infer<typeof ReadRawInputSchema>
export type ReadPageInput = z.infer<typeof ReadPageInputSchema>
export type WriteRawInput = z.infer<typeof WriteRawInputSchema>
export type WritePageInput = z.infer<typeof WritePageInputSchema>
export type AppendJournalInput = z.infer<typeof AppendJournalInputSchema>
export type BranchInput = z.infer<typeof BranchInputSchema>
export type MergeInput = z.infer<typeof MergeInputSchema>
export type DiffInput = z.infer<typeof DiffInputSchema>
export type FileDiff = z.infer<typeof FileDiffSchema>
