import { APP_NAME_PLAIN } from '#/config'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo } from 'react'
import { BreakdownCard, TechCard } from '#/components/dashboard/breakdown-card'
import { EventsCard } from '#/components/dashboard/events-card'
import { MetricsGrid } from '#/components/dashboard/metrics-grid'
import { SiteEmpty } from '#/components/dashboard/site-empty'
import { SiteSwitcher } from '#/components/dashboard/site-switcher'
import { StatsControls } from '#/components/dashboard/stats-controls'
import { TrafficChart } from '#/components/dashboard/traffic-chart'
import { Icon } from '#/components/icons'
import { PageHeader } from '#/components/layout/page-header'
import { SiteStatusPill } from '#/components/sites/site-status'
import { buttonClasses } from '#/components/ui/button'
import { ErrorState, Skeleton } from '#/components/ui/states'
import { useSite, useTimeseries } from '#/data/queries'
import { todayUtc } from '#/lib/date-range'
import { setLastSiteId } from '#/lib/last-site'
import {
  resolveStatsSearch,
  statsQuery,
  statsSearchSchema,
  toStatsSearch,
} from '#/lib/stats-search'
import type { StatsQuery } from '@n101/schemas'
import { DemoGuide } from '#/components/dashboard/demo-guide'
import { OwnerOnly } from '#/components/ui/owner-only'

export const Route = createFileRoute('/_app/sites/$siteId/')({
  head: () => ({ meta: [{ title: `Dashboard · ${APP_NAME_PLAIN}` }] }),
  validateSearch: statsSearchSchema,
  component: DashboardPage,
})

function DashboardPage() {
  const { siteId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate()
  const site = useSite(siteId)
  const today = useMemo(() => todayUtc(), [])
  const { range, trust } = resolveStatsSearch(search, today)
  const query = statsQuery(siteId, range, trust)

  useEffect(() => {
    if (site.data) setLastSiteId(site.data.id)
  }, [site.data])

  if (site.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading dashboard"
        className="flex flex-col gap-5"
      >
        <Skeleton className="h-16 w-1/2" />
        <Skeleton className="h-[164px]" />
        <Skeleton className="h-[300px]" />
      </div>
    )
  }
  if (site.isError) return <ErrorState onRetry={() => void site.refetch()} />
  if (!site.data) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-h1">We could not find that site.</h1>
        <p className="text-muted-strong">It may have been removed.</p>
        <Link to="/sites" className={buttonClasses({ variant: 'secondary' })}>
          Back to your sites
        </Link>
      </div>
    )
  }

  const s = site.data
  const hasEvents = s.firstEventAt !== null

  return (
    <>
      <div className="mb-2 flex flex-wrap justify-end gap-3">
        <SiteSwitcher siteId={s.id} to="/sites/$siteId" />
        <OwnerOnly>
          <Link to="/sites/new" className={buttonClasses()}>
            <Icon name="plus" size={18} />
            Add site
          </Link>
        </OwnerOnly>
      </div>
      <PageHeader
        crumbs={[{ label: 'Sites', to: '/sites' }, { label: s.domain }]}
        title={s.name ?? s.domain}
        description={
          <span className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-sm">
            <span className="font-mono text-ink">{s.domain}</span>
            <SiteStatusPill status={s.status} />
            <Link
              to="/sites/$siteId/settings"
              params={{ siteId: s.id }}
              className="text-muted-strong"
            >
              Site settings
            </Link>
          </span>
        }
        actions={
          hasEvents ? (
            <StatsControls
              range={range}
              trust={trust}
              today={today}
              onChange={(r, t) =>
                void navigate({
                  to: '/sites/$siteId',
                  params: { siteId },
                  search: toStatsSearch(r, t),
                  replace: true,
                })
              }
            />
          ) : null
        }
      />

      <DemoGuide site={s} />

      {hasEvents ? (
        <div className="flex flex-col gap-5">
          <MetricsGrid query={query} range={range} />
          <Traffic query={query} />
          <div className="stagger grid grid-cols-[repeat(auto-fit,minmax(min(440px,100%),1fr))] gap-5">
            <BreakdownCard
              query={query}
              dimension="page"
              title="Top pages"
              col1="Page"
              mono
              tip="Pages ranked by unique visitors. Wallet addresses, transaction hashes and similar IDs in paths are replaced by placeholders such as {account} before anything is stored. Visitors are counted per day and added up."
            />
            <BreakdownCard
              query={query}
              dimension="referrer"
              title="Referrers"
              col1="Source"
              tip="Where visitors came from, taken from the referring site. Only the hostname is kept, never the full URL."
            />
            <BreakdownCard
              query={query}
              dimension="country"
              title="Countries"
              col1="Country"
              tip="Country is derived from the request and the address is discarded immediately. We keep the two-letter code only, never an IP, region or city."
            />
            <TechCard query={query} />
          </div>
          <EventsCard query={query} />
        </div>
      ) : (
        <SiteEmpty site={s} />
      )}
    </>
  )
}

function Traffic({ query }: { query: StatsQuery }) {
  const series = useTimeseries(query)
  if (series.isError)
    return (
      <ErrorState
        title="Could not load the traffic chart"
        onRetry={() => void series.refetch()}
      />
    )
  if (series.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading traffic chart"
        className="rounded-lg border border-hairline bg-card p-6"
      >
        <Skeleton className="mb-5 h-[18px] w-44" />
        <Skeleton className="h-[264px]" />
      </div>
    )
  }
  return <TrafficChart data={series.data} trust={query.trust} />
}
