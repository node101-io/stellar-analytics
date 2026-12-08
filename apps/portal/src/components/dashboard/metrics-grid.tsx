import type { StatsQuery } from '@n101/schemas'
import { useMemo } from 'react'
import { useSummary, useTimeseries } from '#/data/queries'
import { comparisonLabel } from '#/lib/date-range'
import type { DateRangeValue } from '#/lib/date-range'
import { percentChange, pointsChange } from '#/lib/metrics'
import { MetricTile } from '../ui/metric-tile'
import { ErrorState, Skeleton } from '../ui/states'
import { SuspectShare } from './suspect-share'

function TileSkeleton() {
  return (
    <div className="flex min-h-[164px] flex-col justify-between rounded-lg border border-data-border bg-data-card px-[22px] py-5">
      <Skeleton className="h-3.5 w-28" />
      <div className="flex items-end justify-between">
        <Skeleton className="h-[34px] w-[120px]" />
        <Skeleton className="h-10 w-[100px]" />
      </div>
      <Skeleton className="h-3 w-36" />
    </div>
  )
}

export function MetricsGrid({
  query,
  range,
}: {
  query: StatsQuery
  range: DateRangeValue
}) {
  const summary = useSummary(query)
  const series = useTimeseries(query)

  const points = useMemo(() => {
    const data = series.data ?? []
    return {
      pageViews: data.map((p) =>
        query.trust === 'all' ? p.pageViews + p.suspectPageViews : p.pageViews,
      ),
      visitors: data.map((p) => p.uniqueVisitors),
      visits: data.map((p) => p.visits),
      bounce: data.map((p) => p.bounceRate),
      duration: data.map((p) => p.avgSessionSeconds),
    }
  }, [series.data, query.trust])

  if (summary.isError) {
    return (
      <ErrorState
        title="Could not load your metrics"
        onRetry={() => void summary.refetch()}
      />
    )
  }
  if (summary.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading metrics"
        className="flex flex-col gap-5"
      >
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
          {[0, 1, 2, 3].map((i) => (
            <TileSkeleton key={i} />
          ))}
        </div>
        <div className="flex flex-wrap gap-5">
          <div className="min-w-0 flex-[1_1_240px]">
            <TileSkeleton />
          </div>
          <Skeleton className="min-h-[164px] flex-[3_1_520px] rounded-lg" />
        </div>
      </div>
    )
  }

  const { current: c, previous: p, uniqueVisitorsMode, suspect } = summary.data
  const sub = comparisonLabel(range)
  const pct = (cur: number, prev: number | undefined) => {
    const v = percentChange(cur, prev)
    return v === null ? null : { amount: v, unit: '%' as const }
  }
  const pts = pointsChange(c.bounceRate, p?.bounceRate)
  const daily = uniqueVisitorsMode === 'daily'

  return (
    <div className="flex flex-col gap-5">
      <div className="stagger grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
        <MetricTile
          label="Page views"
          tip="Every page load that reaches the tracker. One count per load, refreshes included."
          value={c.pageViews}
          delta={pct(c.pageViews, p?.pageViews)}
          sub={sub}
          points={points.pageViews}
        />
        <MetricTile
          label={daily ? 'Unique visitors' : 'Avg. daily unique visitors'}
          tip={
            daily
              ? 'Distinct visitors counted without cookies or IPs. A visitor is recognised for one day only, then forgotten.'
              : 'The average of exact daily visitor counts over this range. A visitor is recognised for one day only, then forgotten, so people cannot be matched across days and a total for the whole range is not possible.'
          }
          value={c.uniqueVisitors}
          delta={pct(c.uniqueVisitors, p?.uniqueVisitors)}
          sub={sub}
          points={points.visitors}
        />
        <MetricTile
          label="Visits"
          tip="A visit is a run of page views by one visitor. It ends after 30 minutes without activity."
          value={c.visits}
          delta={pct(c.visits, p?.visits)}
          sub={sub}
          points={points.visits}
        />
        <MetricTile
          label="Bounce rate"
          tip="Share of visits that viewed a single page and did nothing else. Lower is better."
          value={c.bounceRate}
          format="percent"
          delta={pts === null ? null : { amount: pts, unit: 'pts' }}
          sub={sub}
          points={points.bounce}
        />
      </div>
      <div className="flex flex-wrap gap-5">
        <div className="min-w-0 flex-[1_1_240px]">
          <MetricTile
            label="Avg. session duration"
            tip="Average time between the first and last page view of a visit. Single-page visits count as zero."
            value={c.avgSessionSeconds}
            format="duration"
            delta={pct(c.avgSessionSeconds, p?.avgSessionSeconds)}
            sub={sub}
            points={points.duration}
          />
        </div>
        <SuspectShare suspect={suspect} />
      </div>
    </div>
  )
}
