import { z } from "zod"

const DEFAULT_PIDS_LIMIT = 256

export const ResearchConfigSchema = z.object({
  targetFiles: z.array(z.string()).default([]),
  runCommand: z.array(z.string()).min(1),
  metricRegex: z.string().min(1),
  better: z.enum(["lower", "higher"]),
  baselineMetric: z.number().optional(),
  patchCommand: z.array(z.string()).min(1).optional(),
  // Containers run with no network and these limits unless the config opts in.
  network: z.boolean().default(false),
  memory: z
    .string()
    .regex(/^[1-9]\d*[bkmg]$/i)
    .default("1g"),
  pidsLimit: z.number().int().positive().default(DEFAULT_PIDS_LIMIT),
})

export type ResearchConfig = z.infer<typeof ResearchConfigSchema>
