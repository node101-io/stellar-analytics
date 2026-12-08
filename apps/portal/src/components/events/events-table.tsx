import type { CustomEventRow } from '@n101/schemas'
import { useId, useMemo, useState } from 'react'
import { formatLastSeen, formatNumber, formatPercent } from '#/lib/format'
import { Icon } from '../icons'
import { Card } from '../ui/card'
import { Sparkline } from '../ui/sparkline'
import type { SortDirection } from '../ui/table'
import { SortTh, Table, TBody, THead, Td, Th, Tr } from '../ui/table'
import { InfoTip } from '../ui/tooltip'

type SortKey = 'name' | 'count'

/** Sort and filter, pure so it is easy to test. */
export function filterAndSort(
  rows: CustomEventRow[],
  query: string,
  key: SortKey,
  dir: SortDirection,
): CustomEventRow[] {
  const q = query.trim().toLowerCase()
  const out = q
    ? rows.filter((r) => r.name.toLowerCase().includes(q))
    : [...rows]
  out.sort((a, b) =>
    key === 'name' ? a.name.localeCompare(b.name) : a.count - b.count,
  )
  if (dir === 'desc') out.reverse()
  return out
}

export function EventsTable({
  rows,
  now,
}: {
  rows: CustomEventRow[]
  now: Date
}) {
  const [query, setQuery] = useState('')
  const [key, setKey] = useState<SortKey>('count')
  const [dir, setDir] = useState<SortDirection>('desc')
  const searchId = useId()
  const shown = useMemo(
    () => filterAndSort(rows, query, key, dir),
    [rows, query, key, dir],
  )

  function sortBy(next: SortKey) {
    if (next === key) setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setKey(next)
      setDir(next === 'name' ? 'asc' : 'desc')
    }
  }

  return (
    <Card
      role="region"
      aria-labelledby="et"
      className="flex min-w-0 flex-[3_1_640px] flex-col gap-3.5 px-6 pt-[22px] pb-3"
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <h2 id="et" className="text-base font-medium">
          All events
        </h2>
        <InfoTip text="Events ranked by count. Share is the event count divided by all custom events in this range." />
        <div className="relative ml-auto">
          <label htmlFor={searchId} className="sr-only-clip">
            Search events
          </label>
          <Icon
            name="search"
            size={16}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-strong"
          />
          <input
            id={searchId}
            type="search"
            placeholder="Search events"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-[38px] w-[220px] rounded-md border border-input-border bg-white pr-3 pl-9 text-sm"
          />
        </div>
      </header>
      <Table label="Custom events table" maxHeight={520}>
        <THead>
          <Tr>
            <SortTh
              active={key === 'name'}
              direction={dir}
              onSort={() => sortBy('name')}
            >
              Event
            </SortTh>
            <SortTh
              active={key === 'count'}
              direction={dir}
              onSort={() => sortBy('count')}
              align="right"
            >
              Count
            </SortTh>
            <Th className="text-right">
              <span className="inline-flex items-center gap-1">
                Unique visitors
                <InfoTip text="Distinct visitors who triggered this event, counted per day and added up." />
              </span>
            </Th>
            <Th className="w-[130px]">Share</Th>
            <Th className="w-[100px]">Trend</Th>
            <Th className="text-right whitespace-nowrap">Last seen</Th>
          </Tr>
        </THead>
        <TBody>
          {shown.map((e) => (
            <Tr key={e.name}>
              <Td className="font-mono text-[13px] whitespace-nowrap">
                {e.name}
              </Td>
              <Td className="num text-right font-medium">
                {formatNumber(e.count)}
              </Td>
              <Td className="num text-right">
                {formatNumber(e.uniqueVisitors)}
              </Td>
              <Td>
                <div className="flex items-center gap-2.5">
                  <div className="h-2 flex-1 overflow-hidden rounded-sm bg-gray-soft">
                    <div
                      className="h-full origin-left animate-bar-grow rounded-sm bg-chart"
                      style={{ width: `${e.sharePct}%` }}
                    />
                  </div>
                  <span className="num w-12 text-right text-[13px] text-neutral-text">
                    {formatPercent(e.sharePct, 0)}
                  </span>
                </div>
              </Td>
              <Td>
                <Sparkline points={e.trend} width={90} height={30} />
              </Td>
              <Td className="text-right text-[13px] whitespace-nowrap text-muted-strong">
                {formatLastSeen(e.lastSeen, now)}
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-strong">
          No events match “{query}”.
        </p>
      ) : null}
    </Card>
  )
}
