import type { StatsQuery } from '@n101/schemas'
import { Link } from '@tanstack/react-router'
import { useCustomEvents } from '#/data/queries'
import { formatNumber } from '#/lib/format'
import { buttonClasses } from '../ui/button'
import { Card } from '../ui/card'
import { Sparkline } from '../ui/sparkline'
import { ErrorState, Skeleton } from '../ui/states'
import { Table, TBody, THead, Td, Th, Tr } from '../ui/table'
import { InfoTip } from '../ui/tooltip'

/** Top custom events on the dashboard, with a link to the full list. */
export function EventsCard({ query }: { query: StatsQuery }) {
  const events = useCustomEvents(query)

  if (events.isError)
    return (
      <ErrorState
        title="Could not load custom events"
        onRetry={() => void events.refetch()}
      />
    )

  return (
    <Card
      role="region"
      aria-labelledby="ce"
      className="flex flex-col gap-1.5 px-6 pt-[22px] pb-2"
    >
      <header className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="ce" className="text-base font-medium">
          Custom events
        </h2>
        <InfoTip text="Named actions your site sends with the tracker, such as swap_completed. Counts only, never wallet addresses." />
        <Link
          to="/sites/$siteId/events"
          params={{ siteId: query.siteId }}
          search={(prev: Record<string, unknown>) => prev}
          className={`${buttonClasses({ variant: 'secondary', size: 'sm' })} ml-auto`}
        >
          View all
        </Link>
      </header>
      {events.isPending ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading custom events"
          className="flex flex-col gap-3 pb-4"
        >
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : events.data.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-strong">
          No custom events in this range. Send one with{' '}
          <span className="font-mono">node101Analytics.track('name')</span>.
        </p>
      ) : (
        <Table label="Top custom events">
          <THead>
            <Tr>
              <Th className="pl-0">Event</Th>
              <Th className="text-right">Count</Th>
              <Th className="text-right">Unique visitors</Th>
              <Th className="w-[130px]">Trend</Th>
            </Tr>
          </THead>
          <TBody>
            {events.data.slice(0, 5).map((e) => (
              <Tr key={e.name}>
                <Td className="pl-0 font-mono text-[13px]">{e.name}</Td>
                <Td className="num text-right font-medium">
                  {formatNumber(e.count)}
                </Td>
                <Td className="num text-right">
                  {formatNumber(e.uniqueVisitors)}
                </Td>
                <Td>
                  <Sparkline points={e.trend} width={110} height={32} />
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Card>
  )
}
