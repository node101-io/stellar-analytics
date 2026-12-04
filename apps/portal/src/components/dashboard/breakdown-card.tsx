import type {
  BreakdownDimension,
  BreakdownRow,
  StatsQuery,
} from '@n101/schemas'
import { useMemo } from 'react'
import { useBreakdown } from '#/data/queries'
import { flagSwatch, rowLabel } from '#/data/labels'
import { formatNumber } from '#/lib/format'
import type { RankedRow, RankedTab } from '../ui/ranked-card'
import { RankedCard } from '../ui/ranked-card'
import { Card } from '../ui/card'
import { ErrorState, Skeleton } from '../ui/states'

/** Repository rows to leaderboard rows. Bars are relative to the top row. */
export function toRankedRows(
  rows: BreakdownRow[],
  dimension: BreakdownDimension,
): RankedRow[] {
  const max = Math.max(1, ...rows.map((r) => r.visitors))
  return rows.map((r) => {
    const flag = dimension === 'country' ? flagSwatch(r.key) : undefined
    return {
      label: rowLabel(dimension, r.key),
      value: formatNumber(r.visitors),
      pct: (r.visitors / max) * 100,
      ...(flag ? { flag } : {}),
      ...(r.normalized ? { badge: 'normalized' } : {}),
    }
  })
}

function CardSkeleton({ title }: { title: string }) {
  return (
    <Card
      role="status"
      aria-busy="true"
      aria-label={`Loading ${title}`}
      className="flex flex-col gap-3 p-6"
    >
      <Skeleton className="mb-2 h-[18px] w-36" />
      {[100, 82, 64, 46, 30].map((w) => (
        <Skeleton key={w} className="h-[38px]" style={{ width: `${w}%` }} />
      ))}
    </Card>
  )
}

interface BreakdownCardProps {
  query: StatsQuery
  dimension: Exclude<BreakdownDimension, 'browser' | 'os' | 'device'>
  title: string
  tip: string
  col1: string
  mono?: boolean
}

export function BreakdownCard({
  query,
  dimension,
  title,
  tip,
  col1,
  mono,
}: BreakdownCardProps) {
  const result = useBreakdown({ ...query, dimension })
  const rows = useMemo(
    () => (result.data ? toRankedRows(result.data, dimension) : []),
    [result.data, dimension],
  )
  if (result.isPending) return <CardSkeleton title={title} />
  if (result.isError)
    return (
      <ErrorState
        title={`Could not load ${title.toLowerCase()}`}
        onRetry={() => void result.refetch()}
      />
    )
  return (
    <RankedCard
      title={title}
      tip={tip}
      col1={col1}
      col2="Visitors"
      rows={rows}
      {...(mono ? { mono } : {})}
    />
  )
}

/** One card, three tabs. */
export function TechCard({ query }: { query: StatsQuery }) {
  const browser = useBreakdown({ ...query, dimension: 'browser' })
  const os = useBreakdown({ ...query, dimension: 'os' })
  const device = useBreakdown({ ...query, dimension: 'device' })
  const title = 'Browsers, OS and devices'

  const tab = (
    id: 'browser' | 'os' | 'device',
    label: string,
    rows: BreakdownRow[] | undefined,
  ): RankedTab => ({ id, label, rows: rows ? toRankedRows(rows, id) : [] })
  const tabs: RankedTab[] = [
    tab('browser', 'Browsers', browser.data),
    tab('os', 'OS', os.data),
    tab('device', 'Devices', device.data),
  ]

  if (browser.isPending || os.isPending || device.isPending)
    return <CardSkeleton title={title} />
  const failed = [browser, os, device].find((r) => r.isError)
  if (failed) {
    return (
      <ErrorState
        title="Could not load browsers, OS and devices"
        onRetry={() =>
          void Promise.all([browser.refetch(), os.refetch(), device.refetch()])
        }
      />
    )
  }
  return (
    <RankedCard
      title={title}
      tip="Coarse browser, operating system and device class. No version strings or fingerprints are kept."
      col1="Name"
      col2="Visitors"
      tabs={tabs}
    />
  )
}
