import type { Site } from '@n101/schemas'
import { Link } from '@tanstack/react-router'
import { useSparkline } from '#/data/queries'
import { formatDate, formatNumber } from '#/lib/format'
import { buttonClasses } from '../ui/button'
import { Card } from '../ui/card'
import { Skeleton } from '../ui/states'
import { Sparkline } from '../ui/sparkline'
import { InfoTip } from '../ui/tooltip'
import { SiteStatusPill } from './site-status'
import { OwnerOnly, useIsOwner } from '#/components/ui/owner-only'

export function SiteCard({ site }: { site: Site }) {
  const spark = useSparkline(site.id)
  const owner = useIsOwner()
  const verified = site.status === 'verified'
  const total = spark.data?.reduce((a, b) => a + b, 0) ?? 0
  const hasEvents = site.firstEventAt !== null

  return (
    <Card
      lift
      className="flex min-w-0 flex-col gap-[22px] p-6"
      role="article"
      aria-label={site.domain}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden
            className="flex size-10 flex-none items-center justify-center rounded-md border border-data-border bg-data-card font-semibold text-data-accent"
          >
            {site.domain.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">
              {verified ? (
                <Link
                  to="/sites/$siteId"
                  params={{ siteId: site.id }}
                  className="no-underline"
                >
                  {site.domain}
                </Link>
              ) : owner ? (
                <Link
                  to="/sites/new"
                  search={{ site: site.id, step: 'verify' }}
                  className="no-underline"
                >
                  {site.domain}
                </Link>
              ) : (
                site.domain
              )}
            </h2>
            <div className="truncate text-[13px] text-muted-strong">
              {site.name ?? 'Unnamed site'}
            </div>
          </div>
        </div>
        <SiteStatusPill status={site.status} />
      </header>

      <div className="flex flex-col gap-2">
        <div className="eyebrow flex items-center gap-1.5">
          Visitors, last 7 days
          <InfoTip text="Daily unique visitors added up over 7 days. Verified traffic only." />
        </div>
        {spark.isPending ? (
          <Skeleton className="h-11" />
        ) : spark.isError ? (
          <p role="alert" className="text-[13px] text-danger">
            Could not load visitors.
          </p>
        ) : (
          <>
            <div className="flex items-end justify-between gap-3">
              <span
                className={`num text-[32px] leading-[1.1] font-medium tracking-[-0.6px] ${hasEvents ? 'text-data-value' : 'text-muted'}`}
              >
                {formatNumber(total)}
              </span>
              <Sparkline
                points={spark.data}
                width={130}
                height={44}
                flat={!hasEvents}
              />
            </div>
            {!hasEvents ? (
              <p className="text-[13px] text-muted-strong">
                {verified
                  ? 'No events yet. Open your site once and the first one lands here.'
                  : 'No data yet. Add the TXT record to start counting.'}
              </p>
            ) : null}
          </>
        )}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-row-line pt-[18px]">
        <span className="text-[13px] text-muted-strong">
          Added {formatDate(site.createdAt)}
        </span>
        {verified ? (
          <Link
            to="/sites/$siteId"
            params={{ siteId: site.id }}
            className={buttonClasses({ variant: 'secondary', size: 'sm' })}
          >
            Open dashboard
          </Link>
        ) : (
          <OwnerOnly>
            <Link
              to="/sites/new"
              search={{ site: site.id, step: 'verify' }}
              className={buttonClasses({ size: 'sm' })}
            >
              Verify now
            </Link>
          </OwnerOnly>
        )}
      </footer>
    </Card>
  )
}
