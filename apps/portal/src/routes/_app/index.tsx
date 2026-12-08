import { APP_NAME_PLAIN, CONSENT_PILL, REGION_CLAIM } from '#/config'
import { Link, createFileRoute } from '@tanstack/react-router'
import { getStartedSteps, progressText } from '#/components/home/get-started'
import { Icon } from '#/components/icons'
import type { IconName } from '#/components/icons'
import { DocsLink } from '#/components/layout/docs-link'
import { PageHeader } from '#/components/layout/page-header'
import { Banner } from '#/components/ui/banner'
import { buttonClasses } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { ChecklistRow } from '#/components/ui/checklist'
import { Pill } from '#/components/ui/pill'
import { ErrorState, Skeleton } from '#/components/ui/states'
import { useSites } from '#/data/queries'
import { greeting } from '#/lib/greeting'
import { cn } from '#/lib/cn'
import { OwnerOnly } from '#/components/ui/owner-only'

export const Route = createFileRoute('/_app/')({
  head: () => ({ meta: [{ title: `Home · ${APP_NAME_PLAIN}` }] }),
  component: HomePage,
})

const NEVER: Array<{ icon: IconName; title: string; body: string }> = [
  { icon: 'eyeOff', title: 'IP addresses', body: 'Never stored.' },
  {
    icon: 'cookie',
    title: 'Cookies',
    body: 'None set. No local storage IDs either.',
  },
  {
    icon: 'wallet',
    title: 'Wallet addresses',
    body: 'Paths are normalized before storage.',
  },
  {
    icon: 'lock',
    title: 'Other tenants’ data',
    body: 'A project only ever sees its own.',
  },
]

function HomePage() {
  const sites = useSites()
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Overview' }, { label: 'Home' }].map((c, i) =>
          i === 0 ? c : c,
        )}
        title={greeting()}
        description="Four steps to your first visitor. It takes about two minutes."
        actions={
          <>
            <DocsLink />
            <OwnerOnly>
              <Link to="/sites/new" className={buttonClasses()}>
                <Icon name="plus" size={18} />
                Add site
              </Link>
            </OwnerOnly>
          </>
        }
      />

      {sites.isPending ? (
        <Skeleton className="mb-6 h-[280px]" />
      ) : sites.isError ? (
        <ErrorState className="mb-6" onRetry={() => void sites.refetch()} />
      ) : (
        <GetStarted sites={sites.data} />
      )}

      <div className="mb-6 flex flex-wrap gap-6">
        <div className="flex min-w-0 flex-[2_1_460px] flex-col">
          <Banner
            eyebrow="Quick start"
            lead="Ship your first tracker"
            emphasis="in 2 minutes."
            body="Add your site, paste one script tag, verify with a DNS record. That is the whole setup."
            action={
              <OwnerOnly>
                <Link to="/sites/new" className={buttonClasses()}>
                  Add your site
                  <Icon name="arrowRight" size={16} />
                </Link>
              </OwnerOnly>
            }
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_300px] flex-col">
          <Banner
            eyebrow="Docs"
            lead="Everything about the snippet,"
            emphasis="in plain English."
            body="Install guides, event tracking and how paths are normalized."
            action={<DocsLink label="Read the docs" variant="primary" />}
          />
        </div>
      </div>

      <PrivacyPanel />
    </>
  )
}

function GetStarted({
  sites,
}: {
  sites: Parameters<typeof getStartedSteps>[0]
}) {
  const steps = getStartedSteps(sites)
  const done = steps.filter((s) => s.done).length
  const current = steps.find((s) => !s.done)?.id
  const pending = sites.find((s) => s.status === 'pending')
  const verified = sites.find((s) => s.status === 'verified')

  function action(id: (typeof steps)[number]['id']) {
    const cls = (primary: boolean) =>
      buttonClasses({ variant: primary ? 'primary' : 'secondary', size: 'sm' })
    const p = current === id
    switch (id) {
      case 'site':
        return (
          <OwnerOnly>
            <Link to="/sites/new" className={cls(p)}>
              Add site
            </Link>
          </OwnerOnly>
        )
      case 'verify':
        return pending ? (
          <OwnerOnly>
            <Link
              to="/sites/new"
              search={{ site: pending.id, step: 'verify' }}
              className={cls(p)}
            >
              Verify
            </Link>
          </OwnerOnly>
        ) : (
          <span aria-disabled="true" className={cn(cls(false), 'opacity-55')}>
            Verify
          </span>
        )
      case 'event':
        return verified ? (
          <Link
            to="/sites/$siteId"
            params={{ siteId: verified.id }}
            className={cls(p)}
          >
            Check
          </Link>
        ) : (
          <span aria-disabled="true" className={cn(cls(false), 'opacity-55')}>
            Check
          </span>
        )
      default:
        return null
    }
  }

  return (
    <Card
      as-section=""
      className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-x-12 gap-y-5 px-8 py-7"
      aria-labelledby="gs"
    >
      <div className="flex max-w-[300px] flex-col gap-3.5">
        <span className="eyebrow" id="gs">
          Get started
        </span>
        <div className="num text-[30px] leading-[1.1] font-medium tracking-[-0.75px]">
          {done} of {steps.length} done
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={steps.length}
          aria-valuenow={done}
          aria-label="Setup progress"
          className="h-1 overflow-hidden rounded-sm bg-hairline"
        >
          <div
            className="h-full bg-brown transition-[width] duration-500"
            style={{ width: `${(done / steps.length) * 100}%` }}
          />
        </div>
        <p className="text-sm text-muted-strong">
          {progressText(done, steps.length)}
        </p>
      </div>
      <ol className="stagger m-0 flex list-none flex-col p-0 [grid-column:span_2]">
        {steps.map((s, i) => (
          <ChecklistRow
            key={s.id}
            title={s.title}
            description={s.description}
            done={s.done}
            action={action(s.id)}
            last={i === steps.length - 1}
          />
        ))}
      </ol>
    </Card>
  )
}

function PrivacyPanel() {
  return (
    <Card
      className="flex flex-col gap-7 px-8 py-7"
      role="region"
      aria-labelledby="nv"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <span className="eyebrow">Privacy</span>
          <h2 id="nv" className="text-2xl font-medium tracking-[-0.5px]">
            What we <span className="emph">never</span> collect
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {REGION_CLAIM ? (
            <Pill variant="ok">
              <Icon name="shield" size={12} />
              {REGION_CLAIM}
            </Pill>
          ) : null}
          <Pill title="Based on how data is processed. Not legal advice.">
            {CONSENT_PILL}
          </Pill>
        </div>
      </div>
      <div className="stagger grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] gap-4">
        {NEVER.map((n) => (
          <div
            key={n.title}
            className="flex items-start gap-3.5 rounded-[14px] border border-row-line bg-panel p-[18px]"
          >
            <span className="flex size-9 flex-none items-center justify-center rounded-sm border border-hairline bg-white">
              <Icon name={n.icon} />
            </span>
            <div>
              <div className="text-[15px] font-semibold">{n.title}</div>
              <div className="mt-0.5 text-sm text-muted-strong">{n.body}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3.5 rounded-[14px] border border-data-border bg-data-card px-5 py-4">
        <span className="eyebrow">How paths are stored</span>
        <span className="font-mono text-[13px] text-muted-strong line-through">
          /account/GBZX…4F2A
        </span>
        <Icon name="arrowRight" size={16} />
        <span className="sr-only-clip">becomes</span>
        <span className="font-mono text-[13px] font-medium text-data-accent">
          /account/&#123;account&#125;
        </span>
      </div>
    </Card>
  )
}
