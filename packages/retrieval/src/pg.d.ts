/** Minimal type shim for optional `pg` dependency (Phase D1). */
declare module "pg" {
  export class Pool {
    constructor(opts: { connectionString: string })
    query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>
    end(): Promise<void>
  }
}
