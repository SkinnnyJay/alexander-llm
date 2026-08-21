/**
 * Postgres FTS retrieval adapter — Phase D1.
 *
 * Only active when DATABASE_URL is set and COMP_FTS_ENABLED=1.
 * Implements the same search/readSnippets shape as RetrievalPort so it can
 * be benchmarked side-by-side against the default search ladder.
 *
 * Uses the `pg` driver directly — no ORM. `pg` is an optional peer dep;
 * the adapter throws at construction time if it's not installed.
 */
/// <reference path="./pg.d.ts" />
import { buildSearchSql, buildUpsertSql, normaliseScores, type FtsHit } from "./fts-helpers"
import { readFileSync, existsSync, readdirSync, statSync } from "fs"
import { join, relative } from "path"

function walkMarkdown(dir: string, base: string, out: string[]): void {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walkMarkdown(full, base, out)
    else if (name.endsWith(".md")) out.push(relative(base, full).replace(/\\/g, "/"))
  }
}

function titleFromContent(content: string, rel: string): string {
  const m = content.match(/^#\s+(.+)$/m)
  return m ? m[1]!.trim() : rel
}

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

  async search(
    _vaultPath: string,
    query: string,
    limit = 12,
  ): Promise<FtsHit[]> {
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

  async readSnippets(
    vaultPath: string,
    hits: FtsHit[],
    maxCharsPerHit = 4000,
  ): Promise<string> {
    const parts: string[] = []
    for (const h of hits) {
      const full = join(vaultPath, h.vaultPath)
      if (!existsSync(full)) continue
      const body = readFileSync(full, "utf-8").slice(0, maxCharsPerHit)
      parts.push(`### ${h.title} (${h.vaultPath})\n\n${body}`)
    }
    return parts.join("\n\n---\n\n")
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
      const content = readFileSync(join(vaultPath, rel), "utf-8")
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
    const sql = readFileSync(migrationPath, "utf-8")
    await this.pool.query(sql)
  }

  async close(): Promise<void> {
    await this.pool.end()
  }
}
