import { z } from "zod"

export const WatchlistSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  queries: z.array(z.string().min(1)).min(1),
  createdAt: z.string().datetime(),
})

export type Watchlist = z.infer<typeof WatchlistSchema>
