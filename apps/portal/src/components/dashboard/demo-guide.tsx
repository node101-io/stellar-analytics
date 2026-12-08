import type { Site } from '@n101/schemas'
import { DEMO_LOGIN, IS_API } from '#/data/auth'
import { TRACKER_ORIGIN } from '#/config'
import { demoPageUrl } from '#/lib/demo-link'
import { buttonClasses } from '../ui/button'
import { useIsOwner } from '../ui/owner-only'
import { Icon } from '../icons'

/**
 * Shown to the read-only demo visitor on a local demo site: how to see the real
 * tracker work. Open the demo page, press buttons, come back and watch the
 * numbers rise. Nothing here changes data.
 */
export function DemoGuide({ site }: { site: Site }) {
  const owner = useIsOwner()
  const url = demoPageUrl(site, TRACKER_ORIGIN)
  if (!showDemoGuide({ demoLogin: DEMO_LOGIN, isApi: IS_API, owner, url }))
    return null
  return <DemoGuideCard site={site} url={url ?? ''} />
}

/** Only for a read-only visitor, in api mode with the demo on, on a site the browser can reach locally. */
export function showDemoGuide(c: {
  demoLogin: boolean
  isApi: boolean
  owner: boolean
  url: string | null
}): boolean {
  return c.demoLogin && c.isApi && !c.owner && c.url !== null
}

export function DemoGuideCard({ site, url }: { site: Site; url: string }) {
  return (
    <section
      aria-labelledby="demo-guide"
      className="mb-5 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-lg border border-data-border bg-data-card px-6 py-5"
    >
      <div className="min-w-[260px] flex-[1_1_420px]">
        <div className="eyebrow">Live demo</div>
        <h2 id="demo-guide" className="mt-1 text-lg font-medium">
          See the real tracker work
        </h2>
        <ol className="mt-2 mb-0 list-decimal pl-5 text-sm text-muted-strong">
          <li>Open the demo page below and press a few buttons.</li>
          <li>
            It shows how many events the server stored, read back from the
            database.
          </li>
          <li>
            Come back here: <strong className="text-ink">Page views</strong>{' '}
            goes up within a few seconds.
          </li>
        </ol>
        <p className="mt-2 mb-0 text-[13px] text-muted-strong">
          {site.domain === 'localhost' || site.domain.endsWith('.localhost') ? (
            <>
              The page runs on this computer. Chrome, Firefox and Edge open{' '}
              <span className="font-mono">{site.domain}</span> by themselves;
              Safari needs{' '}
              <span className="font-mono">127.0.0.1 {site.domain}</span> in{' '}
              <span className="font-mono">/etc/hosts</span>.
            </>
          ) : (
            <>
              The page is served from{' '}
              <span className="font-mono">{site.domain}</span>, the same host as
              the tracker, so the server accepts its events.
            </>
          )}
        </p>
      </div>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonClasses()}
      >
        Open the demo page
        <Icon name="arrowRight" size={16} />
      </a>
    </section>
  )
}
