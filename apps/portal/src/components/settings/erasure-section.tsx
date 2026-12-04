import type { Site } from '@n101/schemas'
import { useId, useState } from 'react'
import { cn } from '#/lib/cn'
import { Button } from '../ui/button'
import { ConfirmDialog } from '../ui/dialog'
import { Field, Input, Select } from '../ui/field'
import { Icon } from '../icons'
import { DemoNotice, SettingsSection } from './section'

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
  site: Site
  sites: Site[]
  today: string
}

/** Erasure form. UI only in phase 1: confirming shows a preview notice and erases nothing. */
export function ErasureSection({ site, sites, today }: ErasureSectionProps) {
  const [siteId, setSiteId] = useState(site.id)
  const [scope, setScope] = useState<Scope>('range')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [prefix, setPrefix] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const uid = useId()
  const target = sites.find((s) => s.id === siteId) ?? site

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
      <Field label="Site">
        {({ id }) => (
          <Select
            id={id}
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
          >
            {sites
              .filter((s) => s.status === 'verified')
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.domain}
                </option>
              ))}
          </Select>
        )}
      </Field>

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
              <div className="mt-3.5 flex flex-wrap gap-3">
                <div className="min-w-[150px] flex-1">
                  <Field label="From">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="date"
                        max={today}
                        value={from}
                        onChange={(e) => setFrom(e.target.value)}
                      />
                    )}
                  </Field>
                </div>
                <div className="min-w-[150px] flex-1">
                  <Field label="To">
                    {({ id }) => (
                      <Input
                        id={id}
                        type="date"
                        max={today}
                        value={to}
                        onChange={(e) => setTo(e.target.value)}
                      />
                    )}
                  </Field>
                </div>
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

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Erase this data?"
        description={
          scope === 'range'
            ? `All data for ${target.domain} from ${from} to ${to} would be removed permanently. Preview only: in this demo nothing is erased.`
            : `All page views for ${target.domain} under ${prefix.trim()} would be removed permanently. Preview only: in this demo nothing is erased.`
        }
        confirmText={target.domain}
        actionLabel="Erase data"
        onConfirm={() =>
          setNotice(
            `Demo: nothing was erased. With the real service this removes the selected data for ${target.domain} and records it in an audit log.`,
          )
        }
      />
    </SettingsSection>
  )
}
