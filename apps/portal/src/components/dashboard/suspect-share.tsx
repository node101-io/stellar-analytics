import type { StatsSummary } from '@n101/schemas'
import { useEffect, useState } from 'react'
import { formatNumber, formatPercent } from '#/lib/format'
import { Pill } from '../ui/pill'
import { InfoTip } from '../ui/tooltip'

const R = 54
const C = 2 * Math.PI * R

/**
 * Suspect traffic is kept and shown next to verified counts, never hidden.
 * This card is always computed over all traffic, whatever the toggle says.
 */
export function SuspectShare({
  suspect,
}: {
  suspect: StatsSummary['suspect']
}) {
  const share = Math.max(0, Math.min(100, suspect.sharePct))
  // Arcs start empty and sweep to their size on the first paint after mount.
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(id)
  }, [])
  const suspectLen = shown ? (C * share) / 100 : 0
  const verifiedLen = shown ? C - (C * share) / 100 : 0
  return (
    <section
      aria-labelledby="sus"
      className="flex min-w-0 flex-[3_1_520px] flex-wrap items-center rounded-lg border border-data-border bg-data-card px-[22px] pt-5 pb-[18px] min-h-[164px] gap-x-7 gap-y-4 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-hover"
    >
      <svg
        width="124"
        height="124"
        viewBox="8 8 124 124"
        aria-hidden
        className="flex-none"
      >
        <circle
          cx="70"
          cy="70"
          r={R}
          fill="none"
          stroke="var(--n101-data-track)"
          strokeWidth="16"
        />
        <circle
          cx="70"
          cy="70"
          r={R}
          fill="none"
          stroke="var(--n101-brown)"
          strokeWidth="16"
          strokeDasharray={`${verifiedLen} ${C}`}
          transform="rotate(-90 70 70)"
          style={{ transition: 'stroke-dasharray 0.9s var(--n101-ease)' }}
        />
        {suspectLen >= 0 ? (
          <circle
            cx="70"
            cy="70"
            r={R}
            fill="none"
            stroke="var(--n101-chart)"
            strokeWidth="16"
            strokeDasharray={`${suspectLen} ${C}`}
            strokeDashoffset={-verifiedLen}
            transform="rotate(-90 70 70)"
            style={{
              transition:
                'stroke-dasharray 0.9s var(--n101-ease), stroke-dashoffset 0.9s var(--n101-ease)',
            }}
          />
        ) : null}
      </svg>
      <div className="flex min-w-0 flex-[1_1_220px] flex-col justify-between gap-1.5 self-stretch">
        <div className="flex items-center gap-1.5 text-sm font-medium text-neutral-text">
          <span id="sus">Suspect traffic share</span>
          <InfoTip text="Share of all page views classified as suspect, such as automated or headless browsers. Suspect traffic is kept and shown next to verified counts." />
        </div>
        <div className="num text-[34px] leading-[1.1] font-medium tracking-[-0.5px] text-data-value">
          {formatPercent(share)}
        </div>
        <p className="max-w-[380px] text-[13px] text-muted-strong">
          Suspect traffic is kept and shown next to verified counts. It is never
          hidden.
        </p>
      </div>
      <ul className="m-0 flex min-w-[180px] flex-[1_1_200px] list-none flex-col gap-3 p-0">
        <li className="flex items-center gap-2.5 text-sm">
          <span
            aria-hidden
            className="size-[7px] flex-none rounded-full bg-brown"
          />
          <span className="flex-1">
            <Pill variant="ok">Verified</Pill>
          </span>
          <span className="num font-medium">
            {formatNumber(suspect.verifiedPageViews)}
          </span>
        </li>
        <li className="flex items-center gap-2.5 text-sm">
          <span
            aria-hidden
            className="size-[7px] flex-none rounded-full bg-chart"
          />
          <span className="flex-1">
            <Pill variant="warn">Suspect</Pill>
          </span>
          <span className="num font-medium">
            {formatNumber(suspect.pageViews)}
          </span>
        </li>
        <li className="text-xs text-muted-strong">Page views in this range.</li>
      </ul>
    </section>
  )
}
