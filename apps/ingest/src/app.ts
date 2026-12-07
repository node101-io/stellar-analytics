import {
  AddSiteInput,
  BreakdownDimension,
  IsoDate,
  TrustFilter,
  verifyRecord,
} from '@n101/schemas'
import type { Site, VerifyResult } from '@n101/schemas'
import { Hono } from 'hono'
import type { Context } from 'hono'
import { cors } from 'hono/cors'
import { z } from 'zod'
import { demoPage } from './demo-page.ts'
import { randomAlnum } from './ids.ts'
import { MAX_BODY_CHARS, collect } from './ingest.ts'
import type { RateLimiter } from './rate-limit.ts'
import type { SaltService } from './salts.ts'
import * as stats from './stats.ts'
import type { SiteRecord, Storage, TenantRecord } from './storage.ts'
import type { TrackerAssets } from './tracker-assets.ts'
import type { DomainVerifier } from './verifier.ts'
import { sha256Hex } from './visitor-key.ts'

export interface AppDeps {
  storage: Storage
  salts: SaltService
  rateLimiter: RateLimiter
  tracker: TrackerAssets
  verifier: DomainVerifier
  /** Milliseconds since epoch. Injected so tests control the day. */
  clock: () => number
  /** Origins allowed to call /api from a browser (the portal). */
  portalOrigins: string[]
  /** Trust CF-Connecting-IP / X-Forwarded-For. Only behind a proxy you control. */
  trustProxy: boolean
  enableDemo: boolean
}

/** What the Node adapter puts on `c.env`. Declared structurally: no Node import here. */
interface NodeBindings {
  incoming?: { socket?: { remoteAddress?: string } }
}

type Env = { Bindings: NodeBindings; Variables: { tenant: TenantRecord } }

const MAX_RANGE_DAYS = 400

/** In memory only: used for the visitor key, then dropped. */
function clientIp(c: Context<Env>, trustProxy: boolean): string {
  if (trustProxy) {
    const cf = c.req.header('cf-connecting-ip')
    if (cf) return cf.trim()
    const xff = c.req.header('x-forwarded-for')?.split(',')[0]?.trim()
    if (xff) return xff
  }
  return c.env.incoming?.socket?.remoteAddress ?? ''
}

function toSite(r: SiteRecord): Site {
  return {
    id: r.id,
    key: r.key,
    domain: r.domain,
    name: r.name,
    status: r.status,
    createdAt: r.createdAt,
    verificationToken: r.verificationToken,
    firstEventAt:
      r.firstEventAt === null ? null : new Date(r.firstEventAt).toISOString(),
    storedEvents: r.storedEvents,
  }
}

const RangeQuery = z
  .object({
    from: IsoDate,
    to: IsoDate,
    trust: TrustFilter.default('verified'),
  })
  .refine((q) => q.from <= q.to, 'from must not be after to')
  .refine(
    (q) => stats.eachDay(q).length <= MAX_RANGE_DAYS,
    `Range is limited to ${MAX_RANGE_DAYS} days`,
  )

export function createApp(deps: AppDeps): Hono<Env> {
  const app = new Hono<Env>()
  const { storage } = deps

  app.onError((err, c) => {
    // Name only: never request data (docs/PRIVACY.md rule 2).
    console.error(`unhandled error: ${err.name}`)
    return c.json({ error: 'Internal error.' }, 500)
  })

  app.get('/health', (c) => c.json({ ok: true, verifier: deps.verifier.mode }))

  // ---- collect ----

  // The tracker runs on other origins. We answer the Origin it sent; the real
  // check (does it match the site's domain?) happens in collect().
  app.use('/e', async (c, next) => {
    const origin = c.req.header('origin')
    if (origin) {
      c.header('Access-Control-Allow-Origin', origin)
      c.header('Access-Control-Allow-Credentials', 'true')
      c.header('Vary', 'Origin')
    }
    if (c.req.method === 'OPTIONS') {
      c.header('Access-Control-Allow-Methods', 'POST, OPTIONS')
      c.header('Access-Control-Allow-Headers', 'content-type')
      c.header('Access-Control-Max-Age', '86400')
      return c.body(null, 204)
    }
    await next()
    return undefined
  })

  app.post('/e', async (c) => {
    const length = Number(c.req.header('content-length') ?? 0)
    if (length > MAX_BODY_CHARS * 4)
      return c.json({ error: 'Payload too large.' }, 413)
    const result = await collect(
      {
        body: await c.req.text(),
        origin: c.req.header('origin') ?? null,
        ip: clientIp(c, deps.trustProxy),
        userAgent: c.req.header('user-agent') ?? '',
        country: c.req.header('cf-ipcountry') ?? null,
        nowMs: deps.clock(),
      },
      { storage, salts: deps.salts, rateLimiter: deps.rateLimiter },
    )
    if (result.ok) return c.body(null, 202)
    return c.json({ error: result.error }, result.status)
  })

  // ---- tracker file ----

  app.get('/v/:version/sc.js', async (c) => {
    const asset = await deps.tracker.get(c.req.param('version'))
    if (!asset) return c.notFound()
    return c.body(asset.code, 200, {
      'Content-Type': 'text/javascript; charset=utf-8',
      // A released version never changes, so it can be cached for good.
      'Cache-Control': 'public, max-age=31536000, immutable',
      // Needed for the integrity attribute on a cross-origin script.
      'Access-Control-Allow-Origin': '*',
    })
  })

  if (deps.enableDemo) {
    // Tells the demo page whether events from this page would be accepted.
    app.get('/demo/check', async (c) => {
      const site = await storage.siteByKey(c.req.query('site') ?? '')
      const pageHost = new URL(c.req.url).hostname.toLowerCase()
      return c.json({
        known: site !== null,
        domain: site?.domain ?? null,
        pageHost,
        match: site !== null && site.domain === pageHost,
      })
    })
    app.get('/demo/*', (c) => demoResponse(c))
    app.get('/demo', (c) => demoResponse(c))
  }
  async function demoResponse(c: Context<Env>): Promise<Response> {
    const asset = await deps.tracker.get(deps.tracker.version)
    return c.html(
      demoPage({
        origin: new URL(c.req.url).origin,
        version: deps.tracker.version,
        integrity: asset?.integrity ?? null,
        siteKey: c.req.query('site') ?? null,
      }),
    )
  }

  // ---- portal API (bearer token = tenant) ----

  const api = new Hono<Env>()
  api.use(
    '*',
    cors({
      origin: deps.portalOrigins,
      allowHeaders: ['authorization', 'content-type'],
      allowMethods: ['GET', 'POST', 'OPTIONS'],
    }),
  )

  // Real auth (email, password, TOTP) is post-MVP. A bearer token maps to a tenant.
  api.use('*', async (c, next) => {
    if (c.req.method === 'OPTIONS') return next()
    const token = /^Bearer (.+)$/.exec(c.req.header('authorization') ?? '')?.[1]
    const tenant = token
      ? await storage.tenantByTokenHash(await sha256Hex(token))
      : null
    if (!tenant) return c.json({ error: 'Unauthorized.' }, 401)
    c.set('tenant', tenant)
    return next()
  })

  /**
   * Every site lookup goes through the caller's tenant. A site that exists but
   * belongs to someone else is indistinguishable from one that does not exist.
   */
  async function ownSite(c: Context<Env>): Promise<SiteRecord | null> {
    return storage.getSite(c.get('tenant').id, c.req.param('id') ?? '')
  }
  const notFound = (c: Context<Env>) =>
    c.json({ error: 'Site not found.' }, 404)

  api.get('/tenant', (c) => {
    const t = c.get('tenant')
    return c.json({ tenant: { id: t.id, name: t.name }, members: t.members })
  })

  api.get('/sites', async (c) => {
    const sites = await storage.listSites(c.get('tenant').id)
    return c.json(sites.map(toSite))
  })

  api.post('/sites', async (c) => {
    const input = AddSiteInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: 'Invalid site.' }, 400)
    const tenantId = c.get('tenant').id
    const existing = (await storage.listSites(tenantId)).find(
      (s) => s.domain === input.data.domain,
    )
    if (existing) return c.json(toSite(existing))
    const site = await storage.addSite({
      id: `s_${randomAlnum(8)}`,
      tenantId,
      key: `st_${randomAlnum(8)}`,
      domain: input.data.domain,
      name: input.data.name?.trim() ? input.data.name.trim() : null,
      status: 'pending',
      createdAt: new Date(deps.clock()).toISOString().slice(0, 10),
      verificationToken: randomAlnum(14),
    })
    return c.json(toSite(site), 201)
  })

  api.get('/sites/:id', async (c) => {
    const site = await ownSite(c)
    return site ? c.json(toSite(site)) : notFound(c)
  })

  api.post('/sites/:id/verify', async (c) => {
    const site = await ownSite(c)
    if (!site) return notFound(c)
    let status = site.status
    if (status !== 'verified' && (await deps.verifier.check(site))) {
      await storage.setSiteStatus(site.id, 'verified')
      status = 'verified'
    }
    const result: VerifyResult = {
      status,
      checkedAt: new Date(deps.clock()).toISOString(),
      record: verifyRecord(site.domain, site.verificationToken),
    }
    return c.json(result)
  })

  api.get('/sites/:id/sparkline', async (c) => {
    const site = await ownSite(c)
    if (!site) return notFound(c)
    const to = stats.isoDay(deps.clock())
    const range = { from: stats.addDays(to, -6), to }
    const [a, b] = stats.windowMs(range)
    const days = stats.dayStats(
      await storage.eventsInRange(site.id, a, b),
      range,
    )
    return c.json(days.map((d) => d.verified.visitors))
  })

  /** Parse ?from&to&trust, then load events for the range and the one before it. */
  async function loadRange(c: Context<Env>) {
    const site = await ownSite(c)
    if (!site) return { error: notFound(c) } as const
    const q = RangeQuery.safeParse(c.req.query())
    if (!q.success)
      return { error: c.json({ error: 'Invalid range.' }, 400) } as const
    const range = { from: q.data.from, to: q.data.to }
    const prev = stats.previousRange(range)
    const [from] = stats.windowMs(prev)
    const [, to] = stats.windowMs(range)
    const events = await storage.eventsInRange(site.id, from, to)
    const [curFrom] = stats.windowMs(range)
    return {
      trust: q.data.trust,
      range,
      prev,
      all: events,
      current: events.filter((e) => e.ts >= curFrom),
    } as const
  }

  api.get('/sites/:id/summary', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    const days = stats.dayStats(r.current, r.range)
    const prevEvents = r.all.filter(
      (e) => e.ts < stats.dayStartMs(r.range.from),
    )
    const prevDays = stats.dayStats(prevEvents, r.prev)
    return c.json(stats.summary(days, prevDays, r.trust))
  })

  api.get('/sites/:id/timeseries', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    return c.json(stats.timeseries(stats.dayStats(r.current, r.range)))
  })

  api.get('/sites/:id/breakdown', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    const dim = BreakdownDimension.safeParse(c.req.query('dimension'))
    if (!dim.success) return c.json({ error: 'Invalid dimension.' }, 400)
    return c.json(stats.breakdown(r.current, dim.data, r.trust))
  })

  api.get('/sites/:id/events', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    return c.json(stats.customEvents(r.current, r.range, r.trust))
  })

  app.route('/api', api)
  return app
}
