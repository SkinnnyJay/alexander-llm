/** Minimal type shim for optional `pg` dependency. */
declare module "pg" {
  export class Pool {
    constructor(opts: { connectionString: string })
    query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>
    end(): Promise<void>
  }
}
