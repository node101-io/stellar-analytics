import Database from 'better-sqlite3'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Turns a local SQLite database (made by `pnpm seed`) into INSERT statements
 * for D1, so the hosted demo gets the same data:
 *
 *   SEED_HASHER=pbkdf2 DEMO_DOMAIN=<ingest host> AUTH_SECRET_KEY=<the Worker's> \
 *     DATABASE_FILE=/tmp/seed.sqlite pnpm seed
 *   node src/export-sql.ts /tmp/seed.sqlite /tmp/seed.sql
 *   wrangler d1 execute DB --remote --file /tmp/seed.sql
 *
 * SEED_HASHER=pbkdf2 matters: Workers cannot verify scrypt hashes. The same
 * AUTH_SECRET_KEY matters too: it encrypts the two-factor secrets.
 */

// Parents before children, so foreign keys hold row by row.
const TABLES = [
  'tenants',
  'users',
  'recovery_codes',
  'sessions',
  'challenges',
  'invites',
  'sites',
  'events',
  'audit_log',
  'daily_salts',
]

const [from, to] = process.argv.slice(2)
if (!from || !to) {
  console.error('Usage: node src/export-sql.ts <seed.sqlite> <out.sql>')
  process.exit(1)
}

const db = new Database(resolve(from), { readonly: true })
const literal = (v: unknown): string => {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number' || typeof v === 'bigint') return String(v)
  return `'${String(v).replace(/'/g, "''")}'`
}

const lines: string[] = []
for (const table of TABLES) {
  const rows = db.prepare(`SELECT * FROM ${table}`).all() as Record<
    string,
    unknown
  >[]
  for (const row of rows) {
    const cols = Object.keys(row)
    lines.push(
      `INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => literal(row[c])).join(', ')});`,
    )
  }
  console.log(`${table}: ${rows.length}`)
}
writeFileSync(resolve(to), `${lines.join('\n')}\n`)
console.log(`Wrote ${lines.length} statements to ${to}`)
