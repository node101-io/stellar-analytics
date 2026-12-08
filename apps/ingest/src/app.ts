import { Hono } from 'hono'
import type { Context } from 'hono'
import { cors } from 'hono/cors'
import { createAuth } from './auth-routes.ts'
import type { AppDeps, Env } from './context.ts'
import { demoPage } from './demo-page.ts'
import { MAX_BODY_CHARS, collect } from './ingest.ts'
import { createSiteRoutes } from './site-routes.ts'
import { isoDay, windowMs } from './stats.ts'
import { createTeamRoutes } from './team-routes.ts'

export type { AppDeps } from './context.ts'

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
        dashboardUrl: site
          ? `${deps.portalUrl.replace(/\/+$/, '')}/sites/${encodeURIComponent(site.id)}`
          : null,
      })
    })
    // What the server has stored for the site today (UTC). Lets the demo page show
    // that the events really arrived. Only exists while the demo page does.
    app.get('/demo/stats', async (c) => {
      const site = await storage.siteByKey(c.req.query('site') ?? '')
      if (!site) return c.json({ error: 'Unknown site.' }, 404)
      const today = isoDay(deps.clock())
      const [from, to] = windowMs({ from: today, to: today })
      const rows = await storage.eventsInRange(site.id, from, to)
      return c.json({
        pageViews: rows.filter((e) => e.type === 'pageview').length,
        events: rows.filter((e) => e.type === 'event').length,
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

  // ---- portal API (cookie session = tenant member) ----

  const api = new Hono<Env>()
  api.use(
    '*',
    cors({
      origin: deps.portalOrigins,
      credentials: true,
      allowHeaders: ['content-type'],
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  )

  // CSRF: the session cookie is SameSite=Lax, and on top of that a browser
  // request that changes anything must come from the portal's own origin.
  // (No Origin header means no browser, so nothing to forge.)
  api.use('*', async (c, next) => {
    const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)
    const origin = c.req.header('origin')
    if (unsafe && origin && !deps.portalOrigins.includes(origin))
      return c.json({ error: 'Origin not allowed.' }, 403)
    return next()
  })

  const auth = createAuth(deps)
  api.route('/auth', auth.routes)
  // Everything below needs a signed-in member of the tenant.
  api.use('*', auth.requireSession)
  api.route('/', createTeamRoutes(deps, auth))
  api.route('/', createSiteRoutes(deps, auth))

  app.route('/api', api)
  return app
}
