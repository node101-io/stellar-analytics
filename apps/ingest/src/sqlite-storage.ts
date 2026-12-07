import type { Member, TrustClass } from '@n101/schemas'
import Database from 'better-sqlite3'
import type {
  NewSite,
  NewTenant,
  SiteRecord,
  Storage,
  StoredEvent,
  TenantRecord,
} from './storage.ts'

// better-sqlite3 is a native add-on (prebuilt binaries for common platforms).
// Nothing outside this file knows SQLite.

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  key TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL,
  name TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  verification_token TEXT NOT NULL,
  UNIQUE (tenant_id, domain)
);
-- No ip column, no user_agent column. Tests assert it.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL REFERENCES sites(id),
  ts INTEGER NOT NULL,
  type TEXT NOT NULL,
  normalized_path TEXT NOT NULL,
  referrer_domain TEXT,
  country TEXT,
  browser TEXT NOT NULL,
  os TEXT NOT NULL,
  device TEXT NOT NULL,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  visitor_key TEXT NOT NULL,
  trust TEXT NOT NULL,
  event_name TEXT
);
CREATE INDEX IF NOT EXISTS events_site_ts ON events (site_id, ts);
CREATE TABLE IF NOT EXISTS daily_salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
`

type Row = Record<string, string | number | null>

const str = (v: unknown): string => String(v)
const strOrNull = (v: unknown): string | null =>
  v === null || v === undefined ? null : String(v)

export class SqliteStorage implements Storage {
  private readonly db: Database.Database

  /** `file` is a path, or ':memory:' for tests. */
  constructor(file: string) {
    this.db = new Database(file)
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('foreign_keys = ON')
    this.db.exec(SCHEMA)
  }

  private closed = false

  close(): void {
    if (this.closed) return
    this.closed = true
    this.db.close()
  }

  /** Test helper: every row of every table, to prove what is (not) stored. */
  dump(): Record<string, Row[]> {
    const tables = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[]
    return Object.fromEntries(
      tables.map(({ name }) => [
        name,
        this.db.prepare(`SELECT * FROM ${name}`).all() as Row[],
      ]),
    )
  }

  // ---- tenants ----

  async tenantCount(): Promise<number> {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM tenants').get() as {
      n: number
    }
    return row.n
  }

  async createTenant(t: NewTenant): Promise<void> {
    this.db
      .prepare('INSERT INTO tenants (id, name, token_hash) VALUES (?, ?, ?)')
      .run(t.id, t.name, t.tokenHash)
    const insert = this.db.prepare(
      "INSERT INTO members (id, tenant_id, name, email, role, status) VALUES (?, ?, ?, ?, ?, 'active')",
    )
    for (const m of t.members) insert.run(m.id, t.id, m.name, m.email, m.role)
  }

  async tenantByTokenHash(hash: string): Promise<TenantRecord | null> {
    const t = this.db
      .prepare('SELECT id, name FROM tenants WHERE token_hash = ?')
      .get(hash) as { id: string; name: string } | undefined
    if (!t) return null
    const members = this.db
      .prepare(
        'SELECT id, name, email, role, status FROM members WHERE tenant_id = ?',
      )
      .all(t.id) as unknown as Member[]
    return { id: t.id, name: t.name, members }
  }

  // ---- sites ----

  private readonly siteSelect = `
    SELECT s.*, (SELECT COUNT(*) FROM events e WHERE e.site_id = s.id) AS stored,
           (SELECT MIN(ts) FROM events e WHERE e.site_id = s.id) AS first_ts
    FROM sites s`

  private toSite(r: Row): SiteRecord {
    return {
      id: str(r.id),
      tenantId: str(r.tenant_id),
      key: str(r.key),
      domain: str(r.domain),
      name: strOrNull(r.name),
      status: r.status === 'verified' ? 'verified' : 'pending',
      createdAt: str(r.created_at),
      verificationToken: str(r.verification_token),
      firstEventAt: r.first_ts === null ? null : Number(r.first_ts),
      storedEvents: Number(r.stored),
    }
  }

  async listSites(tenantId: string): Promise<SiteRecord[]> {
    const rows = this.db
      .prepare(
        `${this.siteSelect} WHERE s.tenant_id = ? ORDER BY s.created_at, s.id`,
      )
      .all(tenantId) as Row[]
    return rows.map((r) => this.toSite(r))
  }

  async getSite(tenantId: string, siteId: string): Promise<SiteRecord | null> {
    const r = this.db
      .prepare(`${this.siteSelect} WHERE s.tenant_id = ? AND s.id = ?`)
      .get(tenantId, siteId) as Row | undefined
    return r ? this.toSite(r) : null
  }

  async siteByKey(key: string): Promise<SiteRecord | null> {
    const r = this.db.prepare(`${this.siteSelect} WHERE s.key = ?`).get(key) as
      Row | undefined
    return r ? this.toSite(r) : null
  }

  async addSite(site: NewSite): Promise<SiteRecord> {
    this.db
      .prepare(
        `INSERT INTO sites (id, tenant_id, key, domain, name, status, created_at, verification_token)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        site.id,
        site.tenantId,
        site.key,
        site.domain,
        site.name,
        site.status,
        site.createdAt,
        site.verificationToken,
      )
    return { ...site, firstEventAt: null, storedEvents: 0 }
  }

  async setSiteStatus(
    siteId: string,
    status: SiteRecord['status'],
  ): Promise<void> {
    this.db
      .prepare('UPDATE sites SET status = ? WHERE id = ?')
      .run(status, siteId)
  }

  // ---- events ----

  async insertEvent(e: StoredEvent): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO events (site_id, ts, type, normalized_path, referrer_domain, country,
           browser, os, device, utm_source, utm_medium, utm_campaign, visitor_key, trust, event_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        e.siteId,
        e.ts,
        e.type,
        e.path,
        e.referrerDomain,
        e.country,
        e.browser,
        e.os,
        e.device,
        e.utmSource,
        e.utmMedium,
        e.utmCampaign,
        e.visitorKey,
        e.trust,
        e.eventName,
      )
  }

  async eventsInRange(
    siteId: string,
    fromMs: number,
    toMs: number,
  ): Promise<StoredEvent[]> {
    const rows = this.db
      .prepare(
        'SELECT * FROM events WHERE site_id = ? AND ts >= ? AND ts < ? ORDER BY ts, id',
      )
      .all(siteId, fromMs, toMs) as Row[]
    return rows.map((r) => ({
      siteId: str(r.site_id),
      ts: Number(r.ts),
      type: r.type === 'event' ? 'event' : 'pageview',
      path: str(r.normalized_path),
      referrerDomain: strOrNull(r.referrer_domain),
      country: strOrNull(r.country),
      browser: str(r.browser),
      os: str(r.os),
      device: str(r.device),
      utmSource: strOrNull(r.utm_source),
      utmMedium: strOrNull(r.utm_medium),
      utmCampaign: strOrNull(r.utm_campaign),
      visitorKey: str(r.visitor_key),
      trust: (r.trust === 'suspect'
        ? 'suspect'
        : 'verified') satisfies TrustClass,
      eventName: strOrNull(r.event_name),
    }))
  }

  // ---- salts ----

  async getOrCreateSalt(day: string, make: () => string): Promise<string> {
    this.db
      .prepare('INSERT OR IGNORE INTO daily_salts (day, salt) VALUES (?, ?)')
      .run(day, make())
    const row = this.db
      .prepare('SELECT salt FROM daily_salts WHERE day = ?')
      .get(day) as { salt: string }
    return row.salt
  }

  async pruneSalts(today: string): Promise<void> {
    this.db.prepare('DELETE FROM daily_salts WHERE day < ?').run(today)
  }
}
