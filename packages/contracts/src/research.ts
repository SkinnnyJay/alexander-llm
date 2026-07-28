import { z } from "zod"

export const ResearchConfigSchema = z.object({
  targetFiles: z.array(z.string()).default([]),
  runCommand: z.array(z.string()).min(1),
  metricRegex: z.string().min(1),
  better: z.enum(["lower", "higher"]),
  baselineMetric: z.number().optional(),
  patchCommand: z.array(z.string()).min(1).optional(),
})

export type ResearchConfig = z.infer<typeof ResearchConfigSchema>
