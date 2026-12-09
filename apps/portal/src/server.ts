import handler, { createServerEntry } from '@tanstack/react-start/server-entry'

/**
 * Server entry (wrangler.jsonc `main`): TanStack Start's default handler, plus
 * an X-Robots-Tag on every rendered page. The portal is not meant to be found
 * by search engines; static files get the same header from public/_headers.
 */
const NO_INDEX = 'noindex, nofollow, noarchive'

export default createServerEntry({
  async fetch(...args: Parameters<typeof handler.fetch>) {
    const res = await handler.fetch(...args)
    const out = new Response(res.body, res)
    out.headers.set('X-Robots-Tag', NO_INDEX)
    return out
  },
})
