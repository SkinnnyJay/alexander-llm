/**
 * Postgres FTS retrieval adapter.
 *
 * Only active when DATABASE_URL is set and COMP_FTS_ENABLED=1.
 * Implements the same search/readSnippets shape as RetrievalPort so it can
 * be benchmarked side-by-side against the default search ladder.
 *
 * Uses the `pg` driver directly, with no ORM. `pg` is an optional peer dep;
 * the adapter throws at construction time if it's not installed.
 */
/// <reference path="./pg.d.ts" />

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { DEFAULT_SEARCH_LIMIT, UTF8 } from "./constants"
import { buildSearchSql, buildUpsertSql, type FtsHit, normaliseScores } from "./fts-helpers"
import { readSnippetsForHits, titleFromContent, walkMarkdown } from "./vault-markdown"

interface PgPool {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>
  end(): Promise<void>
}

export class PostgresFtsAdapter {
  private pool: PgPool

  private constructor(pool: PgPool) {
    this.pool = pool
  }

  static async create(databaseUrl: string): Promise<PostgresFtsAdapter> {
    try {
      const pg = await import("pg")
      const Pool = pg.default?.Pool ?? pg.Pool
      const pool = new Pool({ connectionString: databaseUrl })
      return new PostgresFtsAdapter(pool as PgPool)
    } catch {
      throw new Error("pg package not installed. Run: pnpm add pg (in packages/retrieval or root)")
    }
  }

  async search(_vaultPath: string, query: string, limit = DEFAULT_SEARCH_LIMIT): Promise<FtsHit[]> {
    const q = query.trim()
    if (!q) return []
    const { text } = buildSearchSql(limit)
    const { rows } = await this.pool.query(text, [q, limit])
    return normaliseScores(
      rows.map((r: Record<string, unknown>) => ({
        vaultPath: String(r.vaultPath),
        title: String(r.title),
        snippet: String(r.snippet),
        score: Number(r.score),
      })),
    )
  }

  readSnippets(vaultPath: string, hits: FtsHit[], maxCharsPerHit?: number): Promise<string> {
    return readSnippetsForHits(vaultPath, hits, maxCharsPerHit)
  }

  /**
   * Sync all vault markdown files into the `pages` table.
   * Intended for benchmark seeding, not production hot-path.
   */
  async syncVault(vaultPath: string): Promise<number> {
    const files: string[] = []
    walkMarkdown(join(vaultPath, "wiki"), vaultPath, files)
    walkMarkdown(join(vaultPath, "raw"), vaultPath, files)

    const upsert = buildUpsertSql()
    let count = 0
    for (const rel of files) {
      const content = readFileSync(join(vaultPath, rel), UTF8)
      const title = titleFromContent(content, rel)
      await this.pool.query(upsert, [rel, title, content])
      count++
    }
    return count
  }

  async runMigration(): Promise<void> {
    const migrationPath = join(
      import.meta.dirname ?? new URL(".", import.meta.url).pathname,
      "..",
      "migrations",
      "001-pages.sql",
    )
    const sql = readFileSync(migrationPath, UTF8)
    await this.pool.query(sql)
  }

  async close(): Promise<void> {
    await this.pool.end()
  }
}
