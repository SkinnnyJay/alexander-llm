import { z } from "zod"

export const IngestProfileSchema = z.enum([
  "auto",
  "url",
  "youtube",
  "pdf",
  "file",
  "article",
  "crawl",
  "batch",
])

export type IngestProfile = z.infer<typeof IngestProfileSchema>
