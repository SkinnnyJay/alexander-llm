/**
 * Pure helper functions for Postgres full-text search query building and
 * result ranking. No database dependency, so it is safe for unit testing.
 */

export interface FtsHit {
  vaultPath: string
  title: string
  snippet: string
  score: number
}

/**
 * Sanitise a user query into a tsquery-compatible string.
 * - Strips Postgres tsquery operators that could cause syntax errors
 * - Joins words with `&` (AND) for stricter matching
 * - Returns null for empty / whitespace-only input
 */
export function buildTsQuery(raw: string): string | null {
  const cleaned = raw
    .replace(/[!&|():*<>'"\\]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (cleaned.length === 0) return null
  return cleaned.join(" & ")
}

/**
 * Build the parameterised SQL for a ranked FTS search.
 *
 * Uses `ts_rank_cd` (cover density) which rewards proximity. The query is
 * run through `plainto_tsquery` on the Postgres side so we double-sanitise.
 */
export function buildSearchSql(_limit: number): {
  text: string
  paramIndex: { query: number; limit: number }
} {
  const text = `
SELECT
  vault_path  AS "vaultPath",
  title,
  ts_headline('english', body, plainto_tsquery('english', $1),
    'StartSel=, StopSel=, MaxWords=35, MinWords=15'
  ) AS snippet,
  ts_rank_cd(body_tsv, plainto_tsquery('english', $1)) AS score
FROM pages
WHERE body_tsv @@ plainto_tsquery('english', $1)
ORDER BY score DESC
LIMIT $2;
`.trim()

  return { text, paramIndex: { query: 1, limit: 2 } }
}

/**
 * Build the parameterised SQL for upserting a page row.
 */
export function buildUpsertSql(): string {
  return `
INSERT INTO pages (vault_path, title, body, body_tsv)
VALUES ($1, $2, $3, to_tsvector('english', $3))
ON CONFLICT (vault_path) DO UPDATE
SET title    = EXCLUDED.title,
    body     = EXCLUDED.body,
    body_tsv = EXCLUDED.body_tsv,
    updated_at = now();
`.trim()
}

const MAX_SCORE = 100

/**
 * Normalise raw FTS scores into the 0–100 range used by the search ladder,
 * preserving relative ordering.
 */
export function normaliseScores(hits: FtsHit[]): FtsHit[] {
  if (hits.length === 0) return []
  const maxScore = Math.max(...hits.map((h) => h.score))
  if (maxScore === 0) return hits.map((h) => ({ ...h, score: 0 }))
  return hits.map((h) => ({
    ...h,
    score: Math.round((h.score / maxScore) * MAX_SCORE),
  }))
}
