/**
 * Address of the ingest's tracker demo page for a site: same host as the site's
 * domain (the server only accepts events whose Origin matches it) on the port
 * the tracker is served from. There is a demo page for a site only if a browser
 * can really reach that host:
 *
 * - `*.localhost` sites (the local demo), which browsers send to this machine;
 * - a site whose domain IS the host that serves the tracker (a hosted demo: the
 *   demo site is registered under the ingest's own hostname).
 */
export function demoPageUrl(
  site: { domain: string; key: string },
  trackerOrigin: string,
): string | null {
  let origin: URL
  try {
    origin = new URL(trackerOrigin)
  } catch {
    return null
  }
  const local =
    site.domain === 'localhost' || site.domain.endsWith('.localhost')
  if (!local && site.domain !== origin.hostname) return null
  const port = origin.port ? `:${origin.port}` : ''
  return `${origin.protocol}//${site.domain}${port}/demo?site=${encodeURIComponent(site.key)}`
}
