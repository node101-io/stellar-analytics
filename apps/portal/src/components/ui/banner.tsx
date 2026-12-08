import type { ReactNode } from 'react'

interface BannerProps {
  eyebrow: string
  lead: string
  emphasis: string
  body: string
  action: ReactNode
}

/** Hero banner with concentric rings, used on Home. */
export function Banner({ eyebrow, lead, emphasis, body, action }: BannerProps) {
  return (
    <section className="relative flex h-full min-h-[220px] flex-1 flex-col justify-center overflow-hidden rounded-lg bg-banner px-[38px] py-[34px] text-ink">
      <svg
        viewBox="0 0 900 300"
        preserveAspectRatio="xMaxYMid slice"
        aria-hidden
        className="pointer-events-none absolute inset-0 size-full"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.2"
      >
        {Array.from({ length: 12 }, (_, i) => (
          <circle
            key={i}
            cx="820"
            cy="170"
            r={50 * (i + 1)}
            strokeOpacity={Math.max(0.2, 0.95 - i * 0.07)}
          />
        ))}
      </svg>
      <div className="relative flex max-w-[520px] flex-col items-start gap-3.5">
        <span className="eyebrow">{eyebrow}</span>
        <h2 className="text-[30px] leading-[1.15] font-normal tracking-[-0.75px]">
          {lead} <span className="emph">{emphasis}</span>
        </h2>
        <p className="max-w-[460px] text-base">{body}</p>
        <div className="mt-1.5">{action}</div>
      </div>
    </section>
  )
}
