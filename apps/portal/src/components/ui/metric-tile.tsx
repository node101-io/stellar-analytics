import type { MetricFormat } from '#/lib/format'
import { formatMetric } from '#/lib/format'
import { useCountUp } from '#/lib/use-count-up'
import { Icon } from '../icons'
import { Sparkline } from './sparkline'
import { InfoTip } from './tooltip'

interface MetricTileProps {
  label: string
  tip: string
  value: number
  format?: MetricFormat
  /** Change vs previous period. `unit` is '%' for relative change, 'pts' for percentage points. */
  delta?: { amount: number; unit: '%' | 'pts' | 'new' } | null
  sub?: string
  points?: number[]
}

function deltaText(delta: {
  amount: number
  unit: '%' | 'pts' | 'new'
}): string {
  const n = Math.abs(delta.amount)
  if (delta.unit === 'new') {
    if (n === 0) return 'No change'
    return delta.amount > 0 ? `${n} new` : `${n} fewer`
  }
  return `${n.toFixed(1)}${delta.unit === '%' ? '%' : ' pts'}`
}

export function MetricTile({
  label,
  tip,
  value,
  format = 'number',
  delta,
  sub,
  points = [],
}: MetricTileProps) {
  const shown = useCountUp(value)
  const up = delta != null && delta.amount >= 0

  return (
    <div className="flex min-h-[164px] flex-col justify-between gap-3.5 rounded-lg border border-data-border bg-data-card px-[22px] pt-5 pb-[18px] text-ink transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-hover">
      <div className="flex items-center gap-1.5 text-sm font-medium text-neutral-text">
        <span>{label}</span>
        <InfoTip text={tip} />
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex-none">
          <span className="sr-only-clip">{formatMetric(value, format)}</span>
          <div
            aria-hidden
            className="num text-[34px] leading-[1.1] font-medium tracking-[-0.5px] text-data-value"
          >
            {formatMetric(shown, format)}
          </div>
        </div>
        <Sparkline
          points={points}
          className="h-auto min-w-0 shrink grow-0 basis-[112px]"
        />
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-strong">
        {delta != null ? (
          <span
            className={`inline-flex items-center gap-[3px] font-medium ${up ? 'text-ok-text' : 'text-muted-strong'}`}
          >
            <Icon name={up ? 'arrowUp' : 'arrowDown'} size={12} />
            {deltaText(delta)}
            <span className="sr-only-clip">{up ? 'increase' : 'decrease'}</span>
          </span>
        ) : null}
        {sub ? <span>{sub}</span> : null}
      </div>
    </div>
  )
}
