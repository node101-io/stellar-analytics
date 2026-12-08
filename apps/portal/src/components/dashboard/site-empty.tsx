import type { Site } from '@n101/schemas'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { copyToClipboard } from '#/lib/clipboard'
import { Icon } from '../icons'
import { Button, buttonClasses } from '../ui/button'
import { Pill, PulseDot } from '../ui/pill'
import { scriptTagText } from '../sites/script-tag'
import { OwnerOnly } from '#/components/ui/owner-only'

const GHOSTS = ['Page views', 'Unique visitors', 'Visits', 'Bounce rate']

/**
 * Shown while a site has no events: either DNS is not verified yet, or it is
 * verified and we are listening for the first page view.
 */
export function SiteEmpty({ site }: { site: Site }) {
  const verified = site.status === 'verified'
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <div className="flex animate-fade-up flex-col gap-6">
      <section className="relative flex flex-col items-center gap-[22px] overflow-hidden rounded-xl bg-[linear-gradient(135deg,var(--n101-hero-from),var(--n101-hero-to))] px-10 py-16 text-center text-brown">
        <svg
          viewBox="0 0 900 300"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full"
          fill="none"
          stroke="#fff"
          strokeWidth="1.2"
        >
          {Array.from({ length: 10 }, (_, i) => (
            <circle
              key={i}
              cx="450"
              cy="150"
              r={40 + i * 55}
              strokeOpacity={Math.max(0.15, 0.9 - i * 0.08)}
            />
          ))}
        </svg>
        <div
          role="status"
          className="relative inline-flex items-center gap-3 rounded-full bg-white/75 px-4 py-2 text-xs font-medium tracking-[0.12em] uppercase"
        >
          <PulseDot />
          {verified ? 'Listening for events' : 'Waiting for DNS'}
        </div>
        <h2
          className={`font-display-hero relative font-sans text-[clamp(30px,3.6vw,48px)] ${verified ? 'md:whitespace-nowrap' : 'max-w-[760px]'}`}
          style={{ fontFamily: 'var(--n101-font)' }}
        >
          {verified
            ? 'Waiting for your first event…'
            : 'Verify your domain to start counting.'}
        </h2>
        <p className="relative max-w-[520px] text-[17px] text-ink">
          {verified
            ? `Open ${site.domain} in a new tab. Your first page view shows up here within seconds.`
            : `Add the DNS TXT record for ${site.domain}. Counting starts once it is found.`}
        </p>
        <ul className="relative m-0 flex list-none flex-wrap justify-center gap-2.5 p-0">
          <li>
            <Pill variant="ok" className="h-7 px-3">
              <Icon name="check" size={12} />
              Account created
            </Pill>
          </li>
          <li>
            {verified ? (
              <Pill variant="ok" className="h-7 px-3">
                <Icon name="check" size={12} />
                Domain verified
              </Pill>
            ) : (
              <Pill variant="warn" dot className="h-7 px-3">
                Domain pending
              </Pill>
            )}
          </li>
          <li>
            <Pill className="h-7 bg-white/80 px-3 text-brown">
              <PulseDot className="size-2" />
              First event
            </Pill>
          </li>
        </ul>
        <div className="relative mt-2 flex flex-wrap justify-center gap-3">
          {verified ? (
            <a
              href={`https://${site.domain}`}
              target="_blank"
              rel="noreferrer noopener"
              className={buttonClasses()}
            >
              Open {site.domain}
              <Icon name="external" size={16} />
              <span className="sr-only-clip"> (opens in a new tab)</span>
            </a>
          ) : (
            <OwnerOnly>
              <Link
                to="/sites/new"
                search={{ site: site.id, step: 'verify' }}
                className={buttonClasses()}
              >
                Verify now
                <Icon name="arrowRight" size={16} />
              </Link>
            </OwnerOnly>
          )}
          <Button
            variant="secondary"
            icon={copied ? 'check' : 'copy'}
            onClick={() => {
              void copyToClipboard(scriptTagText(site)).then((ok) => {
                if (!ok) return
                setCopied(true)
                clearTimeout(timer.current)
                timer.current = setTimeout(() => setCopied(false), 2000)
              })
            }}
          >
            {copied ? 'Copied' : 'Copy snippet'}
          </Button>
          <span role="status" className="sr-only-clip">
            {copied ? 'Script tag copied to clipboard' : ''}
          </span>
        </div>
      </section>

      <div>
        <div className="eyebrow mb-3">What you will see here</div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-5">
          {GHOSTS.map((g) => (
            <div
              key={g}
              className="flex min-h-[132px] flex-col justify-between gap-3 rounded-lg border-[1.5px] border-dashed border-data-border bg-data-card/60 px-[22px] py-5"
            >
              <span className="text-sm font-medium text-neutral-text">{g}</span>
              <span
                className="text-[34px] leading-[1.1] font-medium text-[#417f9d]"
                aria-label="No data yet"
              >
                —
              </span>
              <span
                aria-hidden
                className="h-1.5 w-2/3 rounded-full bg-data-border/70"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
