import type { Role, TrustClass } from '@n101/schemas'
import type { D1Database, D1Value } from './cf-types.ts'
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

/**
 * Cloudflare D1 implementation of Storage. D1 is SQLite, so the SQL is the
 * same as sqlite-storage.ts; only the driver differs. A `db.transaction()`
 * there is a `db.batch()` here (D1 runs a batch as one transaction). The
 * schema comes from the D1 migrations in apps/ingest/migrations.
 */

type Row = Record<string, D1Value>

const str = (v: unknown): string => String(v)
const strOrNull = (v: unknown): string | null =>
  v === null || v === undefined ? null : String(v)
const role = (v: unknown): Role => (v === 'owner' ? 'owner' : 'member')

/** Escape LIKE wildcards so a typed path prefix is matched literally. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

const SITE_SELECT = `
  SELECT s.*, (SELECT COUNT(*) FROM events e WHERE e.site_id = s.id) AS stored,
         (SELECT MIN(ts) FROM events e WHERE e.site_id = s.id) AS first_ts
  FROM sites s`

function toUser(r: Row): UserRecord {
  return {
    id: str(r.id),
    tenantId: str(r.tenant_id),
    name: str(r.name),
    email: str(r.email),
    passwordHash: str(r.password_hash),
    role: role(r.role),
    totpSecretEnc: strOrNull(r.totp_secret_enc),
    totpEnabled: Number(r.totp_enabled) === 1,
    totpLastStep: r.totp_last_step === null ? null : Number(r.totp_last_step),
    createdAt: Number(r.created_at),
  }
}

function toInvite(r: Row): InviteRecord {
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

function toSite(r: Row): SiteRecord {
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

function toEvent(r: Row): StoredEvent {
  return {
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
  }
}

export class D1Storage implements Storage {
  protected readonly db: D1Database

  constructor(db: D1Database) {
    this.db = db
  }

  close(): void {
    // A binding has nothing to close.
  }

  private q(sql: string, ...values: D1Value[]) {
    return this.db.prepare(sql).bind(...values)
  }

  private async one(sql: string, ...values: D1Value[]): Promise<Row | null> {
    return this.q(sql, ...values).first<Row>()
  }

  private async many(sql: string, ...values: D1Value[]): Promise<Row[]> {
    return (await this.q(sql, ...values).all<Row>()).results
  }

  private async exec(sql: string, ...values: D1Value[]): Promise<number> {
    return (await this.q(sql, ...values).run()).meta.changes
  }

  // ---- tenants ----

  async hasUsers(): Promise<boolean> {
    return (await this.one('SELECT 1 AS x FROM users LIMIT 1')) !== null
  }

  async createTenant(t: {
    id: string
    name: string
    createdAt: string
  }): Promise<void> {
    await this.exec(
      'INSERT INTO tenants (id, name, created_at) VALUES (?, ?, ?)',
      t.id,
      t.name,
      t.createdAt,
    )
  }

  async getTenant(id: string): Promise<TenantRecord | null> {
    const r = await this.one('SELECT * FROM tenants WHERE id = ?', id)
    return r
      ? { id: str(r.id), name: str(r.name), createdAt: str(r.created_at) }
      : null
  }

  async deleteTenant(id: string): Promise<void> {
    const users = 'SELECT id FROM users WHERE tenant_id = ?'
    await this.db.batch([
      this.q(
        'DELETE FROM events WHERE site_id IN (SELECT id FROM sites WHERE tenant_id = ?)',
        id,
      ),
      this.q('DELETE FROM sites WHERE tenant_id = ?', id),
      this.q('DELETE FROM invites WHERE tenant_id = ?', id),
      this.q('DELETE FROM sessions WHERE tenant_id = ?', id),
      this.q(`DELETE FROM challenges WHERE user_id IN (${users})`, id),
      this.q(`DELETE FROM recovery_codes WHERE user_id IN (${users})`, id),
      this.q('DELETE FROM users WHERE tenant_id = ?', id),
      this.q('DELETE FROM audit_log WHERE tenant_id = ?', id),
      this.q('DELETE FROM tenants WHERE id = ?', id),
    ])
  }

  async deleteTenantIfEmpty(id: string): Promise<void> {
    const r = await this.one(
      `SELECT (SELECT COUNT(*) FROM users WHERE tenant_id = ?) +
              (SELECT COUNT(*) FROM sites WHERE tenant_id = ?) +
              (SELECT COUNT(*) FROM invites WHERE tenant_id = ?) AS n`,
      id,
      id,
      id,
    )
    if (Number(r?.n ?? 0) === 0) await this.deleteTenant(id)
  }

  // ---- users ----

  async createUser(u: NewUser): Promise<void> {
    await this.exec(
      `INSERT INTO users (id, tenant_id, name, email, password_hash, role, totp_secret_enc, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
    const r = await this.one('SELECT * FROM users WHERE email = ?', email)
    return r ? toUser(r) : null
  }

  async userById(id: string): Promise<UserRecord | null> {
    const r = await this.one('SELECT * FROM users WHERE id = ?', id)
    return r ? toUser(r) : null
  }

  async listUsers(tenantId: string): Promise<UserRecord[]> {
    const rows = await this.many(
      'SELECT * FROM users WHERE tenant_id = ? AND totp_enabled = 1 ORDER BY created_at, id',
      tenantId,
    )
    return rows.map(toUser)
  }

  async countOwners(tenantId: string): Promise<number> {
    const r = await this.one(
      "SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND role = 'owner' AND totp_enabled = 1",
      tenantId,
    )
    return Number(r?.n ?? 0)
  }

  async setUserRole(userId: string, newRole: Role): Promise<void> {
    await this.exec('UPDATE users SET role = ? WHERE id = ?', newRole, userId)
  }

  async setTotpSecret(userId: string, secretEnc: string): Promise<void> {
    await this.exec(
      'UPDATE users SET totp_secret_enc = ? WHERE id = ?',
      secretEnc,
      userId,
    )
  }

  async enableTotp(userId: string, step: number): Promise<void> {
    await this.exec(
      'UPDATE users SET totp_enabled = 1, totp_last_step = ? WHERE id = ?',
      step,
      userId,
    )
  }

  async setTotpLastStep(userId: string, step: number): Promise<void> {
    await this.exec(
      'UPDATE users SET totp_last_step = ? WHERE id = ?',
      step,
      userId,
    )
  }

  async deleteUser(userId: string): Promise<void> {
    await this.db.batch([
      this.q('DELETE FROM sessions WHERE user_id = ?', userId),
      this.q('DELETE FROM challenges WHERE user_id = ?', userId),
      this.q('DELETE FROM recovery_codes WHERE user_id = ?', userId),
      this.q('DELETE FROM users WHERE id = ?', userId),
    ])
  }

  async deleteUnfinishedUsers(olderThanMs: number): Promise<void> {
    const stale = await this.many(
      'SELECT id, tenant_id FROM users WHERE totp_enabled = 0 AND created_at < ?',
      olderThanMs,
    )
    for (const u of stale) {
      await this.deleteUser(str(u.id))
      await this.deleteTenantIfEmpty(str(u.tenant_id))
    }
  }

  // ---- recovery codes ----

  async replaceRecoveryCodes(userId: string, hashes: string[]): Promise<void> {
    await this.db.batch([
      this.q('DELETE FROM recovery_codes WHERE user_id = ?', userId),
      ...hashes.map((h) =>
        this.q(
          'INSERT INTO recovery_codes (user_id, code_hash) VALUES (?, ?)',
          userId,
          h,
        ),
      ),
    ])
  }

  async consumeRecoveryCode(userId: string, hash: string): Promise<boolean> {
    return (
      (await this.exec(
        'DELETE FROM recovery_codes WHERE user_id = ? AND code_hash = ?',
        userId,
        hash,
      )) > 0
    )
  }

  // ---- sessions ----

  async createSession(s: SessionRecord): Promise<void> {
    await this.exec(
      'INSERT INTO sessions (id_hash, user_id, tenant_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
      s.idHash,
      s.userId,
      s.tenantId,
      s.createdAt,
      s.expiresAt,
    )
  }

  async sessionByHash(
    idHash: string,
    nowMs: number,
  ): Promise<SessionRecord | null> {
    const r = await this.one(
      'SELECT * FROM sessions WHERE id_hash = ? AND expires_at > ?',
      idHash,
      nowMs,
    )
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
    await this.exec('DELETE FROM sessions WHERE id_hash = ?', idHash)
  }

  async deleteUserSessions(userId: string): Promise<void> {
    await this.exec('DELETE FROM sessions WHERE user_id = ?', userId)
  }

  // ---- challenges ----

  async createChallenge(c: ChallengeRecord): Promise<void> {
    await this.exec(
      'INSERT INTO challenges (id_hash, user_id, kind, expires_at, attempts) VALUES (?, ?, ?, ?, ?)',
      c.idHash,
      c.userId,
      c.kind,
      c.expiresAt,
      c.attempts,
    )
  }

  async challengeByHash(
    idHash: string,
    nowMs: number,
  ): Promise<ChallengeRecord | null> {
    const r = await this.one(
      'SELECT * FROM challenges WHERE id_hash = ? AND expires_at > ?',
      idHash,
      nowMs,
    )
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
    // One statement, so two concurrent wrong codes cannot both read the old count.
    const r = await this.one(
      'UPDATE challenges SET attempts = attempts + 1 WHERE id_hash = ? RETURNING attempts',
      idHash,
    )
    return r ? Number(r.attempts) : 0
  }

  async deleteChallenge(idHash: string): Promise<void> {
    await this.exec('DELETE FROM challenges WHERE id_hash = ?', idHash)
  }

  // ---- invites ----

  async createInvite(i: InviteRecord): Promise<void> {
    await this.exec(
      'INSERT INTO invites (id, tenant_id, email, role, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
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
    const r = await this.one(
      'SELECT * FROM invites WHERE token_hash = ? AND expires_at > ?',
      tokenHash,
      nowMs,
    )
    return r ? toInvite(r) : null
  }

  async inviteById(tenantId: string, id: string): Promise<InviteRecord | null> {
    const r = await this.one(
      'SELECT * FROM invites WHERE tenant_id = ? AND id = ?',
      tenantId,
      id,
    )
    return r ? toInvite(r) : null
  }

  async listInvites(tenantId: string, nowMs: number): Promise<InviteRecord[]> {
    const rows = await this.many(
      'SELECT * FROM invites WHERE tenant_id = ? AND expires_at > ? ORDER BY created_at, id',
      tenantId,
      nowMs,
    )
    return rows.map(toInvite)
  }

  async inviteByEmail(
    tenantId: string,
    email: string,
  ): Promise<InviteRecord | null> {
    const r = await this.one(
      'SELECT * FROM invites WHERE tenant_id = ? AND email = ?',
      tenantId,
      email,
    )
    return r ? toInvite(r) : null
  }

  async replaceInviteToken(
    id: string,
    tokenHash: string,
    expiresAt: number,
  ): Promise<void> {
    await this.exec(
      'UPDATE invites SET token_hash = ?, expires_at = ? WHERE id = ?',
      tokenHash,
      expiresAt,
      id,
    )
  }

  async deleteInvite(id: string): Promise<void> {
    await this.exec('DELETE FROM invites WHERE id = ?', id)
  }

  // ---- sites ----

  async listSites(tenantId: string): Promise<SiteRecord[]> {
    const rows = await this.many(
      `${SITE_SELECT} WHERE s.tenant_id = ? ORDER BY s.created_at, s.id`,
      tenantId,
    )
    return rows.map(toSite)
  }

  async getSite(tenantId: string, siteId: string): Promise<SiteRecord | null> {
    const r = await this.one(
      `${SITE_SELECT} WHERE s.tenant_id = ? AND s.id = ?`,
      tenantId,
      siteId,
    )
    return r ? toSite(r) : null
  }

  async siteByKey(key: string): Promise<SiteRecord | null> {
    const r = await this.one(`${SITE_SELECT} WHERE s.key = ?`, key)
    return r ? toSite(r) : null
  }

  async addSite(site: NewSite): Promise<SiteRecord> {
    await this.exec(
      `INSERT INTO sites (id, tenant_id, key, domain, name, status, created_at, verification_token)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
    await this.exec('UPDATE sites SET status = ? WHERE id = ?', status, siteId)
  }

  async setSiteKey(siteId: string, key: string): Promise<void> {
    await this.exec('UPDATE sites SET key = ? WHERE id = ?', key, siteId)
  }

  async deleteSite(siteId: string): Promise<void> {
    await this.db.batch([
      this.q('DELETE FROM events WHERE site_id = ?', siteId),
      this.q('DELETE FROM sites WHERE id = ?', siteId),
    ])
  }

  // ---- events ----

  async insertEvent(e: StoredEvent): Promise<void> {
    await this.exec(
      `INSERT INTO events (site_id, ts, type, normalized_path, referrer_domain, country,
         browser, os, device, utm_source, utm_medium, utm_campaign, visitor_key, trust, event_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    const rows = await this.many(
      'SELECT * FROM events WHERE site_id = ? AND ts >= ? AND ts < ? ORDER BY ts, id',
      siteId,
      fromMs,
      toMs,
    )
    return rows.map(toEvent)
  }

  async deleteEventsInRange(
    siteId: string,
    fromMs: number,
    toMs: number,
  ): Promise<number> {
    return this.exec(
      'DELETE FROM events WHERE site_id = ? AND ts >= ? AND ts < ?',
      siteId,
      fromMs,
      toMs,
    )
  }

  async deleteEventsByPathPrefix(
    siteId: string,
    prefix: string,
  ): Promise<number> {
    return this.exec(
      "DELETE FROM events WHERE site_id = ? AND normalized_path LIKE ? ESCAPE '\\'",
      siteId,
      `${likeEscape(prefix)}%`,
    )
  }

  // ---- audit ----

  async addAudit(e: AuditEntry): Promise<void> {
    await this.exec(
      'INSERT INTO audit_log (tenant_id, user_id, action, detail, ts) VALUES (?, ?, ?, ?, ?)',
      e.tenantId,
      e.userId,
      e.action,
      JSON.stringify(e.detail),
      e.ts,
    )
  }

  // ---- salts ----

  async getOrCreateSalt(day: string, make: () => string): Promise<string> {
    await this.exec(
      'INSERT OR IGNORE INTO daily_salts (day, salt) VALUES (?, ?)',
      day,
      make(),
    )
    const r = await this.one('SELECT salt FROM daily_salts WHERE day = ?', day)
    if (!r) throw new Error('Salt missing after insert.')
    return str(r.salt)
  }

  async pruneSalts(today: string): Promise<void> {
    await this.exec('DELETE FROM daily_salts WHERE day < ?', today)
  }
}
