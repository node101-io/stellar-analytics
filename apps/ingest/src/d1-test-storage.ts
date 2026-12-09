import Database from 'better-sqlite3'
import { readFileSync, readdirSync } from 'node:fs'
import type {
  D1Database,
  D1PreparedStatement,
  D1Result,
  D1Value,
} from './cf-types.ts'
import { D1Storage } from './d1-storage.ts'

/**
 * Test only: D1Storage over an in-memory SQLite database that behaves like the
 * D1 binding (same method shapes, a batch is one transaction, foreign keys on).
 * The schema comes from the real D1 migrations, so the suite also checks them.
 * Run the whole suite on it with `TEST_STORAGE=d1 pnpm test`.
 */

type Row = Record<string, D1Value>

const migrationsDir = new URL('../migrations/', import.meta.url)

class FakeStatement implements D1PreparedStatement {
  private readonly db: Database.Database
  private readonly sql: string
  private readonly values: D1Value[]

  constructor(db: Database.Database, sql: string, values: D1Value[] = []) {
    this.db = db
    this.sql = sql
    this.values = values
  }

  bind(...values: D1Value[]): D1PreparedStatement {
    return new FakeStatement(this.db, this.sql, values)
  }

  /** Synchronous run, so a batch can sit inside one better-sqlite3 transaction. */
  runSync(): D1Result<Row> {
    const st = this.db.prepare(this.sql)
    if (st.reader) {
      const results = st.all(...this.values) as Row[]
      return { results, meta: { changes: results.length } }
    }
    const info = st.run(...this.values)
    return { results: [], meta: { changes: info.changes } }
  }

  async first<T>(): Promise<T | null> {
    return (this.runSync().results[0] as T | undefined) ?? null
  }

  async all<T>(): Promise<D1Result<T>> {
    return this.runSync() as unknown as D1Result<T>
  }

  async run(): Promise<D1Result<unknown>> {
    return this.runSync()
  }
}

function fakeD1(db: Database.Database): D1Database {
  return {
    prepare: (sql) => new FakeStatement(db, sql),
    batch: async (statements) =>
      db.transaction(() =>
        statements.map((s) => (s as FakeStatement).runSync()),
      )(),
  }
}

export class D1TestStorage extends D1Storage {
  private readonly raw: Database.Database

  constructor() {
    const raw = new Database(':memory:')
    raw.pragma('foreign_keys = ON')
    for (const file of readdirSync(migrationsDir).sort())
      if (file.endsWith('.sql'))
        raw.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
    super(fakeD1(raw))
    this.raw = raw
  }

  /** Every row of every table, like SqliteStorage.dump(). */
  dump(): Record<string, Row[]> {
    const tables = this.raw
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[]
    return Object.fromEntries(
      tables.map(({ name }) => [
        name,
        this.raw.prepare(`SELECT * FROM ${name}`).all() as Row[],
      ]),
    )
  }

  /** Test helper: the column names of every table. */
  columns(): Record<string, string[]> {
    const tables = this.raw
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[]
    return Object.fromEntries(
      tables.map(({ name }) => [
        name,
        (
          this.raw.prepare(`PRAGMA table_info(${name})`).all() as {
            name: string
          }[]
        ).map((c) => c.name),
      ]),
    )
  }

  override close(): void {
    this.raw.close()
  }
}
