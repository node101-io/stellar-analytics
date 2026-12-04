import type { AddSiteInput, Site } from '@n101/schemas'
import { Hostname, verifyRecord } from '@n101/schemas'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useAddSite, useSite, useVerifySite } from '#/data/queries'
import { cleanDomainInput } from '#/lib/domain'
import { cn } from '#/lib/cn'
import { formatTime } from '#/lib/format'
import { CONSENT_CLAIM } from '#/config'
import { Icon } from '../icons'
import { Button, buttonClasses } from '../ui/button'
import { Card } from '../ui/card'
import { CopyButton } from '../ui/copy-button'
import { Field, Input, PrefixInput } from '../ui/field'
import { Pill, PulseDot } from '../ui/pill'
import { ErrorState, Skeleton } from '../ui/states'
import { Table, TBody, THead, Td, Th, Tr } from '../ui/table'
import { ScriptTagBlock } from './script-tag-block'

export type AddSiteStep = 'domain' | 'install' | 'verify'
const STEPS: Array<{ id: AddSiteStep; label: string }> = [
  { id: 'domain', label: 'Domain' },
  { id: 'install', label: 'Install script' },
  { id: 'verify', label: 'Verify DNS' },
]

/** DNS providers want the host part only, e.g. "_node101-verify". */
export function relativeRecordName(fqdn: string, domain: string): string {
  return fqdn.endsWith(`.${domain}`)
    ? fqdn.slice(0, -(domain.length + 1))
    : fqdn
}

interface AddSiteFlowProps {
  siteId: string | undefined
  step: AddSiteStep
  onStep: (step: AddSiteStep, siteId?: string) => void
}

export function AddSiteFlow({ siteId, step, onStep }: AddSiteFlowProps) {
  const site = useSite(siteId ?? '')
  const found = site.data ?? null
  const verified = found?.status === 'verified'
  const stepIndex = STEPS.findIndex((s) => s.id === step)

  return (
    <>
      <ol
        aria-label="Progress"
        className="m-0 mb-7 flex list-none flex-wrap items-center gap-y-3 p-0"
      >
        {STEPS.map((s, i) => {
          const done = i < stepIndex || (s.id === 'verify' && verified)
          const active = i === stepIndex && !done
          return (
            <li
              key={s.id}
              aria-current={active ? 'step' : undefined}
              className="flex items-center"
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    'flex size-[30px] items-center justify-center rounded-full border-[1.5px] text-[13px] font-semibold',
                    done && 'border-ok-text bg-ok-text text-white',
                    active && 'border-brown bg-brown text-white',
                    !done &&
                      !active &&
                      'border-input-border bg-white text-muted-strong',
                  )}
                >
                  {done ? (
                    <Icon name="check" size={16} className="animate-pop" />
                  ) : (
                    i + 1
                  )}
                </span>
                <span
                  className={cn(
                    'text-[15px]',
                    active ? 'font-semibold' : 'font-normal',
                  )}
                >
                  {s.label}
                  {done ? <span className="sr-only-clip"> (done)</span> : null}
                </span>
              </span>
              {i < STEPS.length - 1 ? (
                <span
                  aria-hidden
                  className="relative mx-4 h-px w-14 overflow-hidden bg-line"
                >
                  <span
                    className={cn(
                      'absolute inset-0 origin-left bg-ok-text transition-transform duration-500 ease-[var(--n101-ease)]',
                      done ? 'scale-x-100' : 'scale-x-0',
                    )}
                  />
                </span>
              ) : null}
            </li>
          )
        })}
      </ol>

      <div className="flex flex-wrap items-start gap-6">
        <Card className="flex min-w-0 flex-[1_1_560px] flex-col gap-6 overflow-hidden p-8">
          {/* Each step slides in from the right; keyed so it replays on step change. */}
          <div key={step} className="flex animate-slide-in flex-col gap-6">
            {step === 'domain' ? (
              <DomainStep onCreated={(s) => onStep('install', s.id)} />
            ) : site.isPending ? (
              <Skeleton className="h-48" />
            ) : site.isError ? (
              <ErrorState onRetry={() => void site.refetch()} />
            ) : !found ? (
              <div className="flex flex-col gap-4">
                <h2 className="text-xl font-semibold">
                  We could not find that site.
                </h2>
                <p className="text-muted-strong">
                  It may have been removed. Start again from the domain step.
                </p>
                <div>
                  <Button onClick={() => onStep('domain')}>Add a site</Button>
                </div>
              </div>
            ) : step === 'install' ? (
              <InstallStep
                site={found}
                onBack={() => onStep('domain')}
                onNext={() => onStep('verify', found.id)}
              />
            ) : (
              <VerifyStep
                site={found}
                onBack={() => onStep('install', found.id)}
              />
            )}
          </div>
        </Card>

        <aside className="flex min-w-[260px] flex-[0_1_340px] flex-col gap-4">
          <Card className="flex flex-col gap-[18px] p-6">
            <span className="eyebrow">Good to know</span>
            {[
              [
                'globe',
                'Subdomains are separate sites. Add each one on its own.',
              ],
              [
                'bolt',
                'The script loads with defer, so it never blocks rendering.',
              ],
              [
                'lock',
                'Version and integrity hash are pinned. Browsers refuse a changed script.',
              ],
              [
                'shield',
                `No cookies, no IPs, no wallet addresses. ${CONSENT_CLAIM} Not legal advice.`,
              ],
            ].map(([icon, text]) => (
              <div key={text} className="flex gap-3">
                <span className="pt-0.5 text-data-accent">
                  <Icon name={icon as 'globe'} size={18} />
                </span>
                <p className="text-sm">{text}</p>
              </div>
            ))}
          </Card>
        </aside>
      </div>
    </>
  )
}

function DomainStep({ onCreated }: { onCreated: (site: Site) => void }) {
  const [domain, setDomain] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState<string | undefined>()
  const add = useAddSite()
  const [lastInput, setLastInput] = useState<AddSiteInput | null>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const parsed = Hostname.safeParse(cleanDomainInput(domain))
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          'Enter a hostname such as example.org',
      )
      return
    }
    setError(undefined)
    const input: AddSiteInput = {
      domain: parsed.data,
      ...(name.trim() ? { name: name.trim() } : {}),
    }
    setLastInput(input)
    add.mutate(input, { onSuccess: onCreated })
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <h2 className="text-xl font-semibold tracking-[-0.3px]">
          Which site do you want to measure?
        </h2>
        <p className="text-[15px] text-muted">
          Use the hostname your visitors see, without a path.
        </p>
      </div>
      <Field
        label="Domain"
        {...(error
          ? { error }
          : {
              help: 'Subdomains count as separate sites, so app.aquila.finance is added on its own.',
            })}
      >
        {({ id, describedBy }) => (
          <PrefixInput
            id={id}
            prefix="https://"
            aria-describedby={describedBy}
            aria-invalid={Boolean(error)}
            placeholder="example.org"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
          />
        )}
      </Field>
      <Field
        label={
          <>
            Site name <span className="font-normal text-muted">(optional)</span>
          </>
        }
        help="Only you and your team see this name."
      >
        {({ id, describedBy }) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            placeholder="Aquila App"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>
      {add.isError && lastInput ? (
        <ErrorState
          title="Could not add the site"
          onRetry={() => add.mutate(lastInput, { onSuccess: onCreated })}
        />
      ) : null}
      <div className="flex justify-end">
        <Button
          type="submit"
          loading={add.isPending}
          icon="arrowRight"
          className="flex-row-reverse"
        >
          {add.isPending ? 'Adding…' : 'Continue'}
        </Button>
      </div>
    </form>
  )
}

function InstallStep({
  site,
  onBack,
  onNext,
}: {
  site: Site
  onBack: () => void
  onNext: () => void
}) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-xl font-semibold tracking-[-0.3px]">
          Paste this before the closing head tag.
        </h2>
        <p className="text-[15px] text-muted">
          One tag, on every page you want to measure. No cookie banner needed.
        </p>
      </div>
      <ScriptTagBlock site={site} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(160px,100%),1fr))] gap-3">
        {[
          ['Version', '1.0.0, pinned'],
          ['Integrity', 'SHA-384 hash'],
          ['Site key', site.key],
        ].map(([k, v]) => (
          <div
            key={k}
            className="rounded-md border border-data-border bg-data-card px-4 py-3.5"
          >
            <div className="eyebrow">{k}</div>
            <div className="mt-1 font-mono text-sm text-data-accent">{v}</div>
          </div>
        ))}
      </div>
      <div className="flex justify-between gap-3">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <Button onClick={onNext} icon="arrowRight" className="flex-row-reverse">
          I added it
        </Button>
      </div>
    </>
  )
}

const POLL_MS = 30_000

function VerifyStep({ site, onBack }: { site: Site; onBack: () => void }) {
  const verify = useVerifySite()
  const [lastChecked, setLastChecked] = useState<string | null>(null)
  const record = verifyRecord(site.domain, site.verificationToken)
  const ok = site.status === 'verified'
  const checking = verify.isPending
  const mutate = verify.mutate
  const siteId = site.id

  const check = () =>
    mutate(siteId, { onSuccess: (r) => setLastChecked(r.checkedAt) })

  // "We check every 30 seconds": poll while the record is missing.
  const checkRef = useRef(check)
  checkRef.current = check
  useEffect(() => {
    if (ok) return undefined
    const t = setInterval(() => checkRef.current(), POLL_MS)
    return () => clearInterval(t)
  }, [ok])

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-xl font-semibold tracking-[-0.3px]">
          Add one TXT record at your DNS provider.
        </h2>
        <p className="text-[15px] text-muted">
          This proves the domain is yours. Nothing else changes on your site.
        </p>
      </div>
      <div className="overflow-hidden rounded-[14px] border border-hairline">
        <Table label="DNS TXT record">
          <THead>
            <Tr>
              <Th>Type</Th>
              <Th>Name</Th>
              <Th>Value</Th>
              <Th className="w-px">
                <span className="sr-only-clip">Copy</span>
              </Th>
            </Tr>
          </THead>
          <TBody>
            <Tr>
              <Td>
                <Pill variant="sky">TXT</Pill>
              </Td>
              <Td className="font-mono text-[13px]">
                {relativeRecordName(record.name, site.domain)}
              </Td>
              <Td className="font-mono text-[13px] break-all">
                {record.value}
              </Td>
              <Td>
                <span className="inline-flex">
                  <CopyButton text={record.value} label="Copy record value" />
                </span>
              </Td>
            </Tr>
          </TBody>
        </Table>
      </div>

      {ok ? (
        <div
          role="status"
          className="flex items-start gap-3.5 rounded-[14px] border border-[#b5ddd1] bg-ok-bg px-5 py-[18px]"
        >
          <span className="flex size-6 flex-none items-center justify-center rounded-full bg-ok-text text-white">
            <Icon name="check" size={14} />
          </span>
          <div>
            <div className="text-[15px] font-semibold text-ok-text">
              Domain verified
            </div>
            <div className="text-sm text-[#2f4b44]">
              {site.domain} is ready. Open your site once and the first event
              lands on your dashboard.
            </div>
          </div>
        </div>
      ) : checking ? (
        <div
          role="status"
          className="flex items-start gap-3.5 rounded-[14px] border border-data-border bg-data-card px-5 py-[18px]"
        >
          <Icon
            name="refresh"
            size={22}
            className="animate-spin-slow flex-none text-data-accent"
          />
          <div>
            <div className="text-[15px] font-semibold">Checking now</div>
            <div className="font-mono text-sm text-neutral-text">
              {record.name}
            </div>
          </div>
        </div>
      ) : (
        <div
          role="status"
          className="flex items-start gap-3.5 rounded-[14px] border border-code-string bg-[#fff6e8] px-5 py-[18px]"
        >
          <span className="pt-1.5">
            <PulseDot />
          </span>
          <div>
            <div className="text-[15px] font-semibold">Waiting for DNS</div>
            <div className="text-sm text-neutral-text">
              We check every 30 seconds. DNS changes can take up to an hour to
              show up.
              {lastChecked
                ? ` Last checked at ${formatTime(lastChecked)} UTC.`
                : ''}
            </div>
            <div className="mt-1 text-[13px] text-muted-strong">
              Demo: the mock finds the record on the second check.
            </div>
          </div>
        </div>
      )}
      {verify.isError ? (
        <ErrorState title="The check failed" onRetry={check} />
      ) : null}

      <div className="flex justify-between gap-3">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        {ok ? (
          <Link
            to="/sites/$siteId"
            params={{ siteId: site.id }}
            className={buttonClasses()}
          >
            Go to dashboard
            <Icon name="arrowRight" size={16} />
          </Link>
        ) : (
          <Button onClick={check} loading={checking} icon="refresh">
            {checking ? 'Checking…' : 'Verify now'}
          </Button>
        )}
      </div>
    </>
  )
}
