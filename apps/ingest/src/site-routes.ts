import {
  AddSiteInput,
  BreakdownDimension,
  DeleteConfirm,
  EraseInput,
  IsoDate,
  TrustFilter,
  verifyRecord,
} from '@n101/schemas'
import type { EraseResult, Site, VerifyResult } from '@n101/schemas'
import { Hono } from 'hono'
import type { Context } from 'hono'
import { z } from 'zod'
import type { createAuth } from './auth-routes.ts'
import { firstIssue } from './auth-routes.ts'
import type { AppDeps, Env } from './context.ts'
import { randomAlnum } from './ids.ts'
import * as stats from './stats.ts'
import type { SiteRecord } from './storage.ts'

const MAX_RANGE_DAYS = 400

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

/** Sites, statistics, and the owner-only changes to a site. */
export function createSiteRoutes(
  deps: AppDeps,
  auth: ReturnType<typeof createAuth>,
) {
  const { storage } = deps
  const { requireOwner } = auth
  const routes = new Hono<Env>()

  /**
   * Every site lookup goes through the caller's tenant. A site that exists but
   * belongs to someone else is indistinguishable from one that does not exist.
   */
  async function ownSite(c: Context<Env>): Promise<SiteRecord | null> {
    return storage.getSite(c.get('tenant').id, c.req.param('id') ?? '')
  }
  const notFound = (c: Context<Env>) =>
    c.json({ error: 'Site not found.' }, 404)
  const audit = (
    c: Context<Env>,
    action: string,
    detail: Record<string, string | number | null>,
  ) =>
    storage.addAudit({
      tenantId: c.get('tenant').id,
      userId: c.get('user').id,
      action,
      detail,
      ts: deps.clock(),
    })

  routes.get('/sites', async (c) => {
    const sites = await storage.listSites(c.get('tenant').id)
    return c.json(sites.map(toSite))
  })

  routes.post('/sites', requireOwner, async (c) => {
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

  routes.get('/sites/:id', async (c) => {
    const site = await ownSite(c)
    return site ? c.json(toSite(site)) : notFound(c)
  })

  routes.post('/sites/:id/verify', requireOwner, async (c) => {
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

  /** New site key. The old one stops being accepted at once. */
  routes.post('/sites/:id/regenerate-key', requireOwner, async (c) => {
    const site = await ownSite(c)
    if (!site) return notFound(c)
    const key = `st_${randomAlnum(8)}`
    await storage.setSiteKey(site.id, key)
    await audit(c, 'site.key_regenerated', { siteId: site.id })
    return c.json(toSite({ ...site, key }))
  })

  routes.delete('/sites/:id', requireOwner, async (c) => {
    const site = await ownSite(c)
    if (!site) return notFound(c)
    const input = DeleteConfirm.safeParse(await c.req.json().catch(() => null))
    if (!input.success || input.data.confirm !== site.domain)
      return c.json({ error: 'Type the domain to confirm.' }, 400)
    await storage.deleteSite(site.id)
    await audit(c, 'site.deleted', {
      siteId: site.id,
      events: site.storedEvents,
    })
    return c.body(null, 204)
  })

  routes.post('/sites/:id/erase', requireOwner, async (c) => {
    const site = await ownSite(c)
    if (!site) return notFound(c)
    const input = EraseInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: firstIssue(input.error) }, 400)
    if (input.data.confirm !== site.domain)
      return c.json({ error: 'Type the domain to confirm.' }, 400)

    let deleted: number
    if (input.data.scope === 'range') {
      if (input.data.from > input.data.to)
        return c.json(
          { error: 'The start date must not be after the end date.' },
          400,
        )
      const [from, to] = stats.windowMs(input.data)
      deleted = await storage.deleteEventsInRange(site.id, from, to)
      await audit(c, 'site.data_erased', {
        siteId: site.id,
        scope: 'range',
        from: input.data.from,
        to: input.data.to,
        deleted,
      })
    } else {
      deleted = await storage.deleteEventsByPathPrefix(
        site.id,
        input.data.prefix,
      )
      await audit(c, 'site.data_erased', {
        siteId: site.id,
        scope: 'path',
        prefix: input.data.prefix,
        deleted,
      })
    }
    const result: EraseResult = { deleted }
    return c.json(result)
  })

  routes.get('/sites/:id/sparkline', async (c) => {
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
    const [curFrom, to] = stats.windowMs(range)
    const events = await storage.eventsInRange(site.id, from, to)
    return {
      trust: q.data.trust,
      range,
      prev,
      all: events,
      current: events.filter((e) => e.ts >= curFrom),
    } as const
  }

  routes.get('/sites/:id/summary', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    const days = stats.dayStats(r.current, r.range)
    const prevEvents = r.all.filter(
      (e) => e.ts < stats.dayStartMs(r.range.from),
    )
    const prevDays = stats.dayStats(prevEvents, r.prev)
    return c.json(stats.summary(days, prevDays, r.trust))
  })

  routes.get('/sites/:id/timeseries', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    return c.json(stats.timeseries(stats.dayStats(r.current, r.range)))
  })

  routes.get('/sites/:id/breakdown', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    const dim = BreakdownDimension.safeParse(c.req.query('dimension'))
    if (!dim.success) return c.json({ error: 'Invalid dimension.' }, 400)
    return c.json(stats.breakdown(r.current, dim.data, r.trust))
  })

  routes.get('/sites/:id/events', async (c) => {
    const r = await loadRange(c)
    if ('error' in r) return r.error
    return c.json(stats.customEvents(r.current, r.range, r.trust))
  })

  return routes
}
