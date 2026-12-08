import type { TimeseriesPoint, TrustFilter } from '@n101/schemas'
import { useEffect, useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCompact, formatNumber } from '#/lib/format'
import { evenTickIndexes, shortDate } from '#/lib/metrics'
import { usePrefersReducedMotion } from '#/lib/use-reduced-motion'
import { Card } from '../ui/card'
import { InfoTip } from '../ui/tooltip'

interface TrafficChartProps {
  data: TimeseriesPoint[]
  trust: TrustFilter
}

function TooltipCard({
  active,
  payload,
  label,
  showSuspect,
}: {
  active?: boolean
  payload?: Array<{ payload: TimeseriesPoint }>
  label?: string
  showSuspect: boolean
}) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <div className="flex min-w-[170px] flex-col gap-1.5 rounded-md bg-brown px-3 py-2.5 text-xs text-white shadow-hover">
      <div className="font-semibold">{label ? shortDate(label) : ''}</div>
      <div className="flex justify-between gap-4">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-[7px] rounded-full bg-chart" />
          Verified
        </span>
        <span className="num">{formatNumber(point.pageViews)}</span>
      </div>
      {showSuspect ? (
        <div className="flex justify-between gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="size-[7px] rounded-full bg-chart-2" />
            Suspect
          </span>
          <span className="num">{formatNumber(point.suspectPageViews)}</span>
        </div>
      ) : null}
    </div>
  )
}

/**
 * Page views over time. One orange line for verified traffic, a dark orange line for
 * suspect traffic when it is included. Keyboard: focus the chart, then use the
 * left and right arrow keys (Recharts accessibility layer). The same numbers
 * are also in a screen-reader table below.
 */
export function TrafficChart({ data, trust }: TrafficChartProps) {
  const showSuspect = trust === 'all'
  // Fewer x-axis labels on narrow screens so they never overlap.
  const [width, setWidth] = useState(1000)
  const maxTicks = width < 520 ? 4 : width < 760 ? 5 : 7
  const ticks = useMemo(
    () =>
      evenTickIndexes(data.length, maxTicks).map((i) => data[i]?.date ?? ''),
    [data, maxTicks],
  )
  const few = data.length <= 2
  const reduced = usePrefersReducedMotion()
  // Draw the lines in once per data set. A later window resize must not replay it.
  const [drawing, setDrawing] = useState(true)
  useEffect(() => {
    setDrawing(true)
    const t = setTimeout(() => setDrawing(false), 1200)
    return () => clearTimeout(t)
  }, [data])
  const animate = !reduced && drawing

  return (
    <Card
      role="region"
      aria-labelledby="traffic-title"
      className="flex flex-col gap-[18px] px-6 pt-6 pb-[18px]"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2
            id="traffic-title"
            className="text-lg font-medium tracking-[-0.2px]"
          >
            Traffic over time
          </h2>
          <InfoTip text="Page views per day. The orange line is verified traffic. The dark orange line is suspect traffic, shown when Include suspect is on." />
        </div>
        <div className="flex flex-wrap gap-[18px] text-[13px] text-neutral-text">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="h-[3px] w-3.5 rounded-sm bg-chart" />
            Verified page views
          </span>
          {showSuspect ? (
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden
                className="h-[3px] w-3.5 rounded-sm bg-chart-2"
              />
              Suspect page views
            </span>
          ) : null}
        </div>
      </header>

      <div className="h-[264px] w-full">
        <ResponsiveContainer
          width="100%"
          height="100%"
          onResize={(w) => setWidth(w)}
        >
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            accessibilityLayer
          >
            <defs>
              <linearGradient id="trafficFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0"
                  stopColor="var(--n101-chart)"
                  stopOpacity={0.34}
                />
                <stop
                  offset="1"
                  stopColor="var(--n101-chart)"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--n101-chart-grid)" />
            <XAxis
              dataKey="date"
              ticks={ticks}
              tickFormatter={shortDate}
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              tick={{ fontSize: 11, fill: 'var(--n101-muted-strong)' }}
              interval={0}
            />
            <YAxis
              width={44}
              tickCount={5}
              domain={[0, 'auto']}
              tickFormatter={(v: number) => formatCompact(v)}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: 'var(--n101-muted-strong)' }}
            />
            <ChartTooltip
              cursor={{ stroke: 'var(--n101-data-border)' }}
              content={<TooltipCard showSuspect={showSuspect} />}
            />
            <Area
              type="monotone"
              dataKey="pageViews"
              name="Verified page views"
              stroke="var(--n101-chart)"
              strokeWidth={2.75}
              strokeLinecap="round"
              fill="url(#trafficFill)"
              dot={
                few
                  ? {
                      r: 4,
                      fill: 'var(--n101-chart)',
                      stroke: '#fff',
                      strokeWidth: 2,
                    }
                  : false
              }
              activeDot={{
                r: 6,
                fill: 'var(--n101-chart)',
                stroke: '#fff',
                strokeWidth: 2.5,
              }}
              isAnimationActive={animate}
              animationDuration={900}
              animationEasing="ease-out"
            />
            {showSuspect ? (
              <Line
                type="monotone"
                dataKey="suspectPageViews"
                name="Suspect page views"
                stroke="var(--n101-chart-2)"
                strokeWidth={2}
                strokeLinecap="round"
                dot={few ? { r: 3, fill: 'var(--n101-chart-2)' } : false}
                activeDot={{
                  r: 5,
                  fill: 'var(--n101-chart-2)',
                  stroke: '#fff',
                  strokeWidth: 2,
                }}
                isAnimationActive={animate}
                animationDuration={900}
                animationEasing="ease-out"
              />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="sr-only-clip">
        <table>
          <caption>Page views per day</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Verified page views</th>
              {showSuspect ? <th scope="col">Suspect page views</th> : null}
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.date}>
                <th scope="row">{p.date}</th>
                <td>{p.pageViews}</td>
                {showSuspect ? <td>{p.suspectPageViews}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
