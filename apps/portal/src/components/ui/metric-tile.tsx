import { useMemo } from 'react'
import { paddedRange, smoothPath } from '#/lib/charts'
import type { MetricFormat } from '#/lib/format'
import { formatMetric } from '#/lib/format'
import { useCountUp } from '#/lib/use-count-up'
import { Icon } from '../icons'
import { InfoTip } from './tooltip'

interface MetricTileProps {
  label: string
  tip: string
  value: number
  format?: MetricFormat
  /** Change vs previous period in percent. Positive is up. */
  deltaPct?: number | null
  sub?: string
  points?: number[]
}

export function MetricTile({
  label,
  tip,
  value,
  format = 'number',
  deltaPct,
  sub,
  points = [],
}: MetricTileProps) {
  const shown = useCountUp(value)
  const spark = useMemo(() => {
    const [lo, hi] = paddedRange(points)
    return smoothPath(points, 112, 40, { l: 2, r: 5, t: 5, b: 5 }, lo, hi)
  }, [points])
  const last = spark.points[spark.points.length - 1]
  const up = deltaPct != null && deltaPct >= 0

  return (
    <div className="flex min-h-[164px] flex-col justify-between gap-3.5 rounded-lg border border-data-border bg-data-card px-[22px] pt-5 pb-[18px] text-ink transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-hover">
      <div className="flex items-center gap-1.5 text-sm font-medium text-neutral-text">
        <span>{label}</span>
        <InfoTip text={tip} />
      </div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="sr-only-clip">{formatMetric(value, format)}</span>
          <div
            aria-hidden
            className="num text-[34px] leading-[1.1] font-medium tracking-[-0.5px] text-data-value"
          >
            {formatMetric(shown, format)}
          </div>
        </div>
        {spark.points.length > 1 && last ? (
          <svg
            width="112"
            height="40"
            viewBox="0 0 112 40"
            aria-hidden
            className="flex-none overflow-visible"
          >
            <path d={spark.area} fill="var(--n101-chart-2)" fillOpacity=".1" />
            <path
              d={spark.line}
              fill="none"
              stroke="var(--n101-chart-2)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle
              cx={last[0]}
              cy={last[1]}
              r="3.2"
              fill="var(--n101-chart-2)"
              stroke="#fff"
              strokeWidth="1.5"
            />
          </svg>
        ) : null}
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-strong">
        {deltaPct != null ? (
          <span
            className={`inline-flex items-center gap-[3px] font-medium ${up ? 'text-ok-text' : 'text-muted-strong'}`}
          >
            <Icon name={up ? 'arrowUp' : 'arrowDown'} size={12} />
            {Math.abs(deltaPct).toFixed(1)}%
            <span className="sr-only-clip">{up ? 'increase' : 'decrease'}</span>
          </span>
        ) : null}
        {sub ? <span>{sub}</span> : null}
      </div>
    </div>
  )
}
