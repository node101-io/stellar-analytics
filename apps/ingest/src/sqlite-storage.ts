import type { Role, TrustClass } from '@n101/schemas'
import Database from 'better-sqlite3'
import type {
  AuditEntry,
  ChallengeRecord,
  InviteRecord,
  NewSite,
  NewUser,
  SessionRecord,
  SiteRecord,
  Storage,
  StoredEvent,
  TenantRecord,
  UserRecord,
} from './storage.ts'

// better-sqlite3 is a native add-on (prebuilt binaries for common platforms).
// Nothing outside this file knows SQLite.

const SCHEMA_VERSION = 2

const SCHEMA = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  totp_secret_enc TEXT,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  totp_last_step INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS users_tenant ON users (tenant_id);
CREATE TABLE IF NOT EXISTS recovery_codes (
  user_id TEXT NOT NULL REFERENCES users(id),
  code_hash TEXT NOT NULL,
  PRIMARY KEY (user_id, code_hash)
);
CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS challenges (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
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
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
`

type Row = Record<string, string | number | null>

const str = (v: unknown): string => String(v)
const strOrNull = (v: unknown): string | null =>
  v === null || v === undefined ? null : String(v)
const role = (v: unknown): Role => (v === 'owner' ? 'owner' : 'member')

/** Escape LIKE wildcards so a typed path prefix is matched literally. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

export class SqliteStorage implements Storage {
  private readonly db: Database.Database
  private closed = false

  /** `file` is a path, or ':memory:' for tests. */
  constructor(file: string) {
    this.db = new Database(file)
    this.db.pragma('journal_mode = WAL')
    this.migrate()
    this.db.pragma('foreign_keys = ON')
  }

  /**
   * Version 1 had one bearer token per tenant and a members table. Version 2
   * has real accounts. Sites and events are kept; the old tenant stays as an
   * organization without accounts (`pnpm seed` can give it one in development).
   */
  private migrate(): void {
    const version = this.db.pragma('user_version', { simple: true }) as number
    if (version >= SCHEMA_VERSION) {
      this.db.exec(SCHEMA)
      return
    }
    const old = (
      this.db.pragma('table_info(tenants)') as { name: string }[]
    ).some((c) => c.name === 'token_hash')
    this.db.pragma('foreign_keys = OFF')
    this.db.transaction(() => {
      if (old) {
        this.db.exec(`
          CREATE TABLE tenants_v2 (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
          INSERT INTO tenants_v2 (id, name, created_at) SELECT id, name, date('now') FROM tenants;
          DROP TABLE IF EXISTS members;
          DROP TABLE tenants;
          ALTER TABLE tenants_v2 RENAME TO tenants;
        `)
      }
      this.db.exec(SCHEMA)
      this.db.pragma(`user_version = ${SCHEMA_VERSION}`)
    })()
  }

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

  /** Test helper: the column names of every table. */
  columns(): Record<string, string[]> {
    const tables = this.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all() as { name: string }[]
    return Object.fromEntries(
      tables.map(({ name }) => [
        name,
        (
          this.db.prepare(`PRAGMA table_info(${name})`).all() as {
            name: string
          }[]
        ).map((c) => c.name),
      ]),
    )
  }

  // ---- tenants ----

  async hasUsers(): Promise<boolean> {
    return this.db.prepare('SELECT 1 FROM users LIMIT 1').get() !== undefined
  }

  async createTenant(t: {
    id: string
    name: string
    createdAt: string
  }): Promise<void> {
    this.db
      .prepare('INSERT INTO tenants (id, name, created_at) VALUES (?, ?, ?)')
      .run(t.id, t.name, t.createdAt)
  }

  async getTenant(id: string): Promise<TenantRecord | null> {
    const r = this.db.prepare('SELECT * FROM tenants WHERE id = ?').get(id) as
      Row | undefined
    return r
      ? { id: str(r.id), name: str(r.name), createdAt: str(r.created_at) }
      : null
  }

  async deleteTenant(id: string): Promise<void> {
    this.db.transaction(() => {
      this.db
        .prepare(
          'DELETE FROM events WHERE site_id IN (SELECT id FROM sites WHERE tenant_id = ?)',
        )
        .run(id)
      this.db.prepare('DELETE FROM sites WHERE tenant_id = ?').run(id)
      this.db.prepare('DELETE FROM invites WHERE tenant_id = ?').run(id)
      this.db.prepare('DELETE FROM sessions WHERE tenant_id = ?').run(id)
      const users = 'SELECT id FROM users WHERE tenant_id = ?'
      this.db
        .prepare(`DELETE FROM challenges WHERE user_id IN (${users})`)
        .run(id)
      this.db
        .prepare(`DELETE FROM recovery_codes WHERE user_id IN (${users})`)
        .run(id)
      this.db.prepare('DELETE FROM users WHERE tenant_id = ?').run(id)
      this.db.prepare('DELETE FROM audit_log WHERE tenant_id = ?').run(id)
      this.db.prepare('DELETE FROM tenants WHERE id = ?').run(id)
    })()
  }

  async deleteTenantIfEmpty(id: string): Promise<void> {
    const left = this.db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM users WHERE tenant_id = ?) +
                (SELECT COUNT(*) FROM sites WHERE tenant_id = ?) +
                (SELECT COUNT(*) FROM invites WHERE tenant_id = ?) AS n`,
      )
      .get(id, id, id) as { n: number }
    if (left.n === 0) await this.deleteTenant(id)
  }

  // ---- users ----

  private toUser(r: Row): UserRecord {
    return {
      id: str(r.id),
      tenantId: str(r.tenant_id),
      name: str(r.name),
      email: str(r.email),
      passwordHash: str(r.password_hash),
      role: role(r.role),
      totpSecretEnc: strOrNull(r.totp_secret_enc),
      totpEnabled: r.totp_enabled === 1,
      totpLastStep: r.totp_last_step === null ? null : Number(r.totp_last_step),
      createdAt: Number(r.created_at),
    }
  }

  async createUser(u: NewUser): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO users (id, tenant_id, name, email, password_hash, role, totp_secret_enc, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        u.id,
        u.tenantId,
        u.name,
        u.email,
        u.passwordHash,
        u.role,
        u.totpSecretEnc,
        u.createdAt,
      )
  }

  async userByEmail(email: string): Promise<UserRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as Row | undefined
    return r ? this.toUser(r) : null
  }

  async userById(id: string): Promise<UserRecord | null> {
    const r = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      Row | undefined
    return r ? this.toUser(r) : null
  }

  async listUsers(tenantId: string): Promise<UserRecord[]> {
    const rows = this.db
      .prepare(
        'SELECT * FROM users WHERE tenant_id = ? AND totp_enabled = 1 ORDER BY created_at, id',
      )
      .all(tenantId) as Row[]
    return rows.map((r) => this.toUser(r))
  }

  async countOwners(tenantId: string): Promise<number> {
    const r = this.db
      .prepare(
        "SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND role = 'owner' AND totp_enabled = 1",
      )
      .get(tenantId) as { n: number }
    return r.n
  }

  async setUserRole(userId: string, newRole: Role): Promise<void> {
    this.db
      .prepare('UPDATE users SET role = ? WHERE id = ?')
      .run(newRole, userId)
  }

  async setTotpSecret(userId: string, secretEnc: string): Promise<void> {
    this.db
      .prepare('UPDATE users SET totp_secret_enc = ? WHERE id = ?')
      .run(secretEnc, userId)
  }

  async enableTotp(userId: string, step: number): Promise<void> {
    this.db
      .prepare(
        'UPDATE users SET totp_enabled = 1, totp_last_step = ? WHERE id = ?',
      )
      .run(step, userId)
  }

  async setTotpLastStep(userId: string, step: number): Promise<void> {
    this.db
      .prepare('UPDATE users SET totp_last_step = ? WHERE id = ?')
      .run(step, userId)
  }

  async deleteUser(userId: string): Promise<void> {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
      this.db.prepare('DELETE FROM challenges WHERE user_id = ?').run(userId)
      this.db
        .prepare('DELETE FROM recovery_codes WHERE user_id = ?')
        .run(userId)
      this.db.prepare('DELETE FROM users WHERE id = ?').run(userId)
    })()
  }

  async deleteUnfinishedUsers(olderThanMs: number): Promise<void> {
    const stale = this.db
      .prepare(
        'SELECT id, tenant_id FROM users WHERE totp_enabled = 0 AND created_at < ?',
      )
      .all(olderThanMs) as { id: string; tenant_id: string }[]
    for (const u of stale) {
      await this.deleteUser(u.id)
      await this.deleteTenantIfEmpty(u.tenant_id)
    }
  }

  // ---- recovery codes ----

  async replaceRecoveryCodes(userId: string, hashes: string[]): Promise<void> {
    this.db.transaction(() => {
      this.db
        .prepare('DELETE FROM recovery_codes WHERE user_id = ?')
        .run(userId)
      const insert = this.db.prepare(
        'INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)',
      )
      for (const h of hashes) insert.run(userId, h)
    })()
  }

  async consumeRecoveryCode(userId: string, hash: string): Promise<boolean> {
    return (
      this.db
        .prepare(
          'DELETE FROM recovery_codes WHERE user_id = ? AND code_hash = ?',
        )
        .run(userId, hash).changes > 0
    )
  }

  // ---- sessions ----

  async createSession(s: SessionRecord): Promise<void> {
    this.db
      .prepare(
        'INSERT INTO sessions (id_hash, user_id, tenant_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(s.idHash, s.userId, s.tenantId, s.createdAt, s.expiresAt)
  }

  async sessionByHash(
    idHash: string,
    nowMs: number,
  ): Promise<SessionRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM sessions WHERE id_hash = ? AND expires_at > ?')
      .get(idHash, nowMs) as Row | undefined
    return r
      ? {
          idHash: str(r.id_hash),
          userId: str(r.user_id),
          tenantId: str(r.tenant_id),
          createdAt: Number(r.created_at),
          expiresAt: Number(r.expires_at),
        }
      : null
  }

  async deleteSession(idHash: string): Promise<void> {
    this.db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(idHash)
  }

  async deleteUserSessions(userId: string): Promise<void> {
    this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
  }

  // ---- challenges ----

  async createChallenge(c: ChallengeRecord): Promise<void> {
    this.db
      .prepare(
        'INSERT INTO challenges (id_hash, user_id, kind, expires_at, attempts) VALUES (?, ?, ?, ?, ?)',
      )
      .run(c.idHash, c.userId, c.kind, c.expiresAt, c.attempts)
  }

  async challengeByHash(
    idHash: string,
    nowMs: number,
  ): Promise<ChallengeRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM challenges WHERE id_hash = ? AND expires_at > ?')
      .get(idHash, nowMs) as Row | undefined
    return r
      ? {
          idHash: str(r.id_hash),
          userId: str(r.user_id),
          kind: r.kind === 'setup' ? 'setup' : 'login',
          expiresAt: Number(r.expires_at),
          attempts: Number(r.attempts),
        }
      : null
  }

  async bumpChallenge(idHash: string): Promise<number> {
    this.db
      .prepare(
        'UPDATE challenges SET attempts = attempts + 1 WHERE id_hash = ?',
      )
      .run(idHash)
    const r = this.db
      .prepare('SELECT attempts FROM challenges WHERE id_hash = ?')
      .get(idHash) as { attempts: number } | undefined
    return r?.attempts ?? 0
  }

  async deleteChallenge(idHash: string): Promise<void> {
    this.db.prepare('DELETE FROM challenges WHERE id_hash = ?').run(idHash)
  }

  // ---- invites ----

  private toInvite(r: Row): InviteRecord {
    return {
      id: str(r.id),
      tenantId: str(r.tenant_id),
      email: str(r.email),
      role: role(r.role),
      tokenHash: str(r.token_hash),
      createdAt: Number(r.created_at),
      expiresAt: Number(r.expires_at),
    }
  }

  async createInvite(i: InviteRecord): Promise<void> {
    this.db
      .prepare(
        'INSERT INTO invites (id, tenant_id, email, role, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        i.id,
        i.tenantId,
        i.email,
        i.role,
        i.tokenHash,
        i.createdAt,
        i.expiresAt,
      )
  }

  async inviteByTokenHash(
    tokenHash: string,
    nowMs: number,
  ): Promise<InviteRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM invites WHERE token_hash = ? AND expires_at > ?')
      .get(tokenHash, nowMs) as Row | undefined
    return r ? this.toInvite(r) : null
  }

  async inviteById(tenantId: string, id: string): Promise<InviteRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM invites WHERE tenant_id = ? AND id = ?')
      .get(tenantId, id) as Row | undefined
    return r ? this.toInvite(r) : null
  }

  async listInvites(tenantId: string, nowMs: number): Promise<InviteRecord[]> {
    const rows = this.db
      .prepare(
        'SELECT * FROM invites WHERE tenant_id = ? AND expires_at > ? ORDER BY created_at, id',
      )
      .all(tenantId, nowMs) as Row[]
    return rows.map((r) => this.toInvite(r))
  }

  async inviteByEmail(
    tenantId: string,
    email: string,
  ): Promise<InviteRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM invites WHERE tenant_id = ? AND email = ?')
      .get(tenantId, email) as Row | undefined
    return r ? this.toInvite(r) : null
  }

  async replaceInviteToken(
    id: string,
    tokenHash: string,
    expiresAt: number,
  ): Promise<void> {
    this.db
      .prepare('UPDATE invites SET token_hash = ?, expires_at = ? WHERE id = ?')
      .run(tokenHash, expiresAt, id)
  }

  async deleteInvite(id: string): Promise<void> {
    this.db.prepare('DELETE FROM invites WHERE id = ?').run(id)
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

  async setSiteKey(siteId: string, key: string): Promise<void> {
    this.db.prepare('UPDATE sites SET key = ? WHERE id = ?').run(key, siteId)
  }

  async deleteSite(siteId: string): Promise<void> {
    this.db.transaction(() => {
      this.db.prepare('DELETE FROM events WHERE site_id = ?').run(siteId)
      this.db.prepare('DELETE FROM sites WHERE id = ?').run(siteId)
    })()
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

  async deleteEventsInRange(
    siteId: string,
    fromMs: number,
    toMs: number,
  ): Promise<number> {
    return this.db
      .prepare('DELETE FROM events WHERE site_id = ? AND ts >= ? AND ts < ?')
      .run(siteId, fromMs, toMs).changes
  }

  async deleteEventsByPathPrefix(
    siteId: string,
    prefix: string,
  ): Promise<number> {
    return this.db
      .prepare(
        "DELETE FROM events WHERE site_id = ? AND normalized_path LIKE ? ESCAPE '\\'",
      )
      .run(siteId, `${likeEscape(prefix)}%`).changes
  }

  // ---- audit ----

  async addAudit(e: AuditEntry): Promise<void> {
    this.db
      .prepare(
        'INSERT INTO audit_log (tenant_id, user_id, action, detail, ts) VALUES (?, ?, ?, ?, ?)',
      )
      .run(e.tenantId, e.userId, e.action, JSON.stringify(e.detail), e.ts)
  }

  // ---- salts ----

  async getOrCreateSalt(day: string, make: () => string): Promise<string> {
    this.db
      .prepare('INSERT OR IGNORE INTO daily_salts (day, salt) VALUES (?, ?)')
      .run(day, make())
    const row = this.db
      .prepare('SELECT salt FROM daily_salts WHERE day = ?')
      .get(day) as {
      salt: string
    }
    return row.salt
  }

  async pruneSalts(today: string): Promise<void> {
    this.db.prepare('DELETE FROM daily_salts WHERE day < ?').run(today)
  }
}
