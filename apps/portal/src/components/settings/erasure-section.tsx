import type { Site } from '@n101/schemas'
import { useId, useState } from 'react'
import { rangePresets } from '#/lib/calendar'
import { cn } from '#/lib/cn'
import { formatEventCount } from '#/lib/format'
import { Button } from '../ui/button'
import { ConfirmDialog } from '../ui/dialog'
import { Field, Input } from '../ui/field'
import { DateRangeCalendar } from '../ui/date-range-calendar'
import { Icon } from '../icons'
import { useEraseData, useLiveActions } from '#/data/queries'
import { DemoNotice, ErrorNote, SettingsSection, errorText } from './section'

type Scope = 'range' | 'path'

/** Pure validation, so the rules are testable. Returns an error message or null. */
export function validateErasure(
  scope: Scope,
  v: { from: string; to: string; prefix: string },
  today: string,
): string | null {
  if (scope === 'range') {
    if (!v.from || !v.to) return 'Choose a start and end date.'
    if (v.from > v.to) return 'The start date must not be after the end date.'
    if (v.to > today) return 'The end date cannot be in the future.'
    return null
  }
  const p = v.prefix.trim()
  if (!p.startsWith('/')) return 'The path must start with /.'
  if (/[?#\s]/.test(p)) return 'Use a path only: no query, fragment or spaces.'
  return null
}

interface ErasureSectionProps {
  /** The site chosen at the top of the settings page. There is no second selector. */
  site: Site
  today: string
}

/**
 * Erasure form for the site chosen at the top of the page. With the real
 * service confirming erases; in the demo it only shows a note.
 */
export function ErasureSection({ site, today }: ErasureSectionProps) {
  const [scope, setScope] = useState<Scope>('range')
  // Start on last month (as in the design). Nothing is erased until the domain is typed.
  const initial = rangePresets(today).find((p) => p.id === 'last-month')
  const [from, setFrom] = useState(initial?.from ?? today)
  const [to, setTo] = useState(initial?.to ?? today)
  const [prefix, setPrefix] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const uid = useId()
  const live = useLiveActions()
  const erase = useEraseData()
  const target = site

  if (site.storedEvents === 0) {
    return (
      <SettingsSection
        title="Data erasure"
        description="Permanently remove stored data for a site. This cannot be undone."
      >
        <p className="text-sm text-muted-strong">
          <span className="font-mono">{site.domain}</span> has no stored data
          yet, so there is nothing to erase.
        </p>
      </SettingsSection>
    )
  }

  function start() {
    const err = validateErasure(scope, { from, to, prefix }, today)
    setError(err)
    setNotice(null)
    if (!err) setConfirm(true)
  }

  const optionClass = (on: boolean) =>
    cn(
      'flex items-start gap-3.5 rounded-md border bg-white p-4',
      on ? 'border-brown bg-[#fdfbfa]' : 'border-line hover:border-line-hover',
    )

  return (
    <SettingsSection
      title="Data erasure"
      description="Permanently remove stored data for a site. This cannot be undone."
    >
      <div>
        <div className="mb-1.5 text-[13px] font-medium">Site</div>
        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <span
            aria-hidden
            className="size-[7px] flex-none rounded-full bg-ok-dot"
          />
          <span className="font-mono">{site.domain}</span>
          <span className="num text-[13px] text-muted-strong">
            {formatEventCount(site.storedEvents)}
          </span>
        </div>
        <p className="mt-1.5 text-[13px] text-muted-strong">
          The site chosen at the top of this page. To erase another site, pick
          it there first.
        </p>
      </div>

      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-1.5 p-0 text-[13px] font-medium">Scope</legend>
        <div className={optionClass(scope === 'range')}>
          <input
            id={`${uid}-range`}
            type="radio"
            name={`${uid}-scope`}
            className="mt-1 size-5 cursor-pointer accent-brown"
            checked={scope === 'range'}
            onChange={() => setScope('range')}
          />
          <div className="min-w-0 flex-1">
            <label htmlFor={`${uid}-range`} className="block cursor-pointer">
              <span className="block text-[15px] font-semibold">
                Time range
              </span>
              <span className="block text-[13px] text-muted-strong">
                Everything recorded between two dates.
              </span>
            </label>
            {scope === 'range' ? (
              <div className="mt-3.5">
                <DateRangeCalendar
                  from={from}
                  to={to}
                  today={today}
                  onChange={(r) => {
                    setFrom(r.from)
                    setTo(r.to)
                    setError(null)
                  }}
                />
              </div>
            ) : null}
          </div>
        </div>
        <div className={optionClass(scope === 'path')}>
          <input
            id={`${uid}-path`}
            type="radio"
            name={`${uid}-scope`}
            className="mt-1 size-5 cursor-pointer accent-brown"
            checked={scope === 'path'}
            onChange={() => setScope('path')}
          />
          <div className="min-w-0 flex-1">
            <label htmlFor={`${uid}-path`} className="block cursor-pointer">
              <span className="block text-[15px] font-semibold">
                Path prefix
              </span>
              <span className="block text-[13px] text-muted-strong">
                Every page view under a path, such as /account/.
              </span>
            </label>
            {scope === 'path' ? (
              <div className="mt-3.5">
                <Field label="Path starts with">
                  {({ id }) => (
                    <Input
                      id={id}
                      className="font-mono text-sm"
                      placeholder="/account/"
                      value={prefix}
                      onChange={(e) => setPrefix(e.target.value)}
                    />
                  )}
                </Field>
              </div>
            ) : null}
          </div>
        </div>
      </fieldset>

      {error ? (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 max-w-[340px] text-[13px] text-muted-strong">
          You will be asked to type the domain to confirm.
        </p>
        <Button variant="danger" onClick={start}>
          <Icon name="trash" size={18} />
          Erase data
        </Button>
      </div>
      {notice ? <DemoNotice>{notice}</DemoNotice> : null}
      {erase.isError ? <ErrorNote>{errorText(erase.error)}</ErrorNote> : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Erase this data?"
        description={
          scope === 'range'
            ? `All data for ${target.domain} from ${from} to ${to} will be removed permanently.${live ? '' : ' Preview only: in this demo nothing is erased.'}`
            : `All page views for ${target.domain} under ${prefix.trim()} will be removed permanently.${live ? '' : ' Preview only: in this demo nothing is erased.'}`
        }
        confirmText={target.domain}
        actionLabel="Erase data"
        onConfirm={() => {
          if (!live) {
            setNotice(
              `Demo: nothing was erased. With the real service this removes the selected data for ${target.domain} and records it in an audit log.`,
            )
            return
          }
          setNotice(null)
          erase.mutate(
            {
              siteId: target.id,
              input:
                scope === 'range'
                  ? { scope: 'range', confirm: target.domain, from, to }
                  : {
                      scope: 'path',
                      confirm: target.domain,
                      prefix: prefix.trim(),
                    },
            },
            {
              onSuccess: (r) =>
                setNotice(
                  `Erased ${r.deleted.toLocaleString('en')} ${r.deleted === 1 ? 'event' : 'events'} from ${target.domain}. It is recorded in the audit log.`,
                ),
            },
          )
        }}
      />
    </SettingsSection>
  )
}
