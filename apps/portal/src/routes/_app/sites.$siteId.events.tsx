import { APP_NAME_PLAIN } from '#/config'
import type { StatsQuery } from '@n101/schemas'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMemo, useEffect } from 'react'
import { SiteSwitcher } from '#/components/dashboard/site-switcher'
import { StatsControls } from '#/components/dashboard/stats-controls'
import { EventsTable } from '#/components/events/events-table'
import { Icon } from '#/components/icons'
import { PageHeader } from '#/components/layout/page-header'
import {
  CodeBlock,
  CodeAttr,
  CodeComment,
  CodeString,
  CodeTag,
} from '#/components/ui/code-block'
import { buttonClasses } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { MetricTile } from '#/components/ui/metric-tile'
import { EmptyState, ErrorState, Skeleton } from '#/components/ui/states'
import { useCustomEvents, useSite, useSummary } from '#/data/queries'
import { comparisonLabel, previousRange, todayUtc } from '#/lib/date-range'
import { percentChange } from '#/lib/metrics'
import { setLastSiteId } from '#/lib/last-site'
import {
  resolveStatsSearch,
  statsQuery,
  statsSearchSchema,
  toStatsSearch,
} from '#/lib/stats-search'
import { OwnerOnly } from '#/components/ui/owner-only'

export const Route = createFileRoute('/_app/sites/$siteId/events')({
  head: () => ({ meta: [{ title: `Custom events · ${APP_NAME_PLAIN}` }] }),
  validateSearch: statsSearchSchema,
  component: EventsPage,
})

const SNIPPET = "window.node101Analytics.track('swap_completed')"

function EventsPage() {
  const { siteId } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate()
  const site = useSite(siteId)
  const today = useMemo(() => todayUtc(), [])
  const now = useMemo(() => new Date(), [])
  const { range, trust } = resolveStatsSearch(search, today)
  const query = statsQuery(siteId, range, trust)

  useEffect(() => {
    if (site.data) setLastSiteId(site.data.id)
  }, [site.data])

  if (site.isPending) return <Skeleton className="h-64" />
  if (site.isError) return <ErrorState onRetry={() => void site.refetch()} />
  if (!site.data) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-h1">We could not find that site.</h1>
        <Link to="/sites" className={buttonClasses({ variant: 'secondary' })}>
          Back to your sites
        </Link>
      </div>
    )
  }
  const s = site.data

  return (
    <>
      <div className="mb-2 flex flex-wrap justify-end gap-3">
        <SiteSwitcher siteId={s.id} to="/sites/$siteId/events" />
        <OwnerOnly>
          <Link to="/sites/new" className={buttonClasses()}>
            <Icon name="plus" size={18} />
            Add site
          </Link>
        </OwnerOnly>
      </div>
      <PageHeader
        crumbs={[{ label: 'Sites', to: '/sites' }, { label: 'Custom events' }]}
        title="Custom events."
        description={
          <>
            What visitors do on{' '}
            <span className="font-mono text-ink">{s.domain}</span>, counted by
            name.
          </>
        }
        actions={
          s.firstEventAt ? (
            <StatsControls
              range={range}
              trust={trust}
              today={today}
              onChange={(r, t) =>
                void navigate({
                  to: '/sites/$siteId/events',
                  params: { siteId },
                  search: toStatsSearch(r, t),
                  replace: true,
                })
              }
            />
          ) : null
        }
      />
      {s.firstEventAt ? (
        <EventsContent
          query={query}
          now={now}
          sub={comparisonLabel(range)}
          aside={<SendEventCard />}
        />
      ) : (
        <EmptyState
          eyebrow="No events yet"
          title="Nothing to count yet"
          body={`Custom events appear here once ${s.domain} receives its first page view and sends an event.`}
        >
          <Link
            to="/sites/$siteId"
            params={{ siteId: s.id }}
            className={buttonClasses()}
          >
            Go to the dashboard
          </Link>
        </EmptyState>
      )}
      {s.firstEventAt ? null : (
        <div className="mt-5 flex max-w-[420px] flex-col gap-4">
          <SendEventCard />
        </div>
      )}
    </>
  )
}

function SendEventCard() {
  return (
    <>
      <Card className="flex flex-col gap-3.5 p-6">
        <span className="eyebrow">Send an event</span>
        <p className="text-sm">
          Call the tracker after your own action completes. Example:
        </p>
        <CodeBlock label="Example event call" copyText={SNIPPET}>
          <CodeComment>// after swap succeeds</CodeComment>
          {'\n'}
          <CodeAttr>window.node101Analytics</CodeAttr>.<CodeTag>track</CodeTag>(
          <CodeString>'swap_completed'</CodeString>)
        </CodeBlock>
        <p className="text-[13px] text-muted-strong">
          Use short snake_case names. Names only, no values.
        </p>
      </Card>
      <div className="flex gap-3 rounded-lg border border-data-border bg-data-card px-5 py-[18px]">
        <span className="pt-px text-data-accent">
          <Icon name="wallet" size={18} />
        </span>
        <div>
          <div className="text-sm font-semibold">Keep wallets out of names</div>
          <p className="mt-0.5 text-[13px] text-neutral-text">
            Names that look like Stellar addresses are rejected, so a wallet can
            never end up in your data.
          </p>
        </div>
      </div>
    </>
  )
}

function EventsContent({
  query,
  now,
  sub,
  aside,
}: {
  query: StatsQuery
  now: Date
  sub: string
  aside: React.ReactNode
}) {
  const current = useCustomEvents(query)
  const prevRange = useMemo(() => previousRange(query), [query])
  const previous = useCustomEvents({ ...query, ...prevRange })
  const summary = useSummary(query)

  if (current.isError)
    return (
      <ErrorState
        title="Could not load custom events"
        onRetry={() => void current.refetch()}
      />
    )
  if (current.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading custom events"
        className="flex flex-col gap-5"
      >
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[164px] rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-[360px] rounded-lg" />
      </div>
    )
  }

  const rows = current.data
  const total = rows.reduce((a, r) => a + r.count, 0)
  const prevRows = previous.data
  const prevTotal = prevRows ? prevRows.reduce((a, r) => a + r.count, 0) : null
  const visits = summary.data?.current.visits ?? 0
  const prevVisits = summary.data?.previous?.visits ?? null
  const perVisit = visits ? total / visits : 0
  const prevPerVisit =
    prevVisits && prevTotal !== null ? prevTotal / prevVisits : null
  const pct = (cur: number, prev: number | null) => {
    const v = percentChange(cur, prev)
    return v === null ? null : { amount: v, unit: '%' as const }
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        eyebrow="No custom events"
        title="No events in this range"
        body="Try a longer range, or send your first event with the snippet below."
      >
        <div className="flex max-w-[420px] flex-col gap-4">{aside}</div>
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="stagger grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
        <MetricTile
          label="Events tracked"
          tip="Total custom events received in this range."
          value={total}
          delta={pct(total, prevTotal)}
          sub={sub}
          points={rows[0]?.trend ?? []}
        />
        <MetricTile
          label="Event names"
          tip="Distinct event names seen in this range."
          value={rows.length}
          delta={
            prevRows
              ? { amount: rows.length - prevRows.length, unit: 'new' }
              : null
          }
          sub={sub}
          points={[]}
        />
        <MetricTile
          label="Events per visit"
          tip="Custom events divided by visits. Above 1 means visitors do several things per visit."
          value={perVisit}
          format="decimal"
          delta={pct(perVisit, prevPerVisit)}
          sub={sub}
          points={[]}
        />
      </div>
      <div className="flex flex-wrap items-start gap-5">
        <EventsTable rows={rows} now={now} />
        <aside className="flex min-w-[280px] flex-[1_1_320px] flex-col gap-4">
          {aside}
        </aside>
      </div>
    </div>
  )
}
