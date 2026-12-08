import { APP_NAME_PLAIN } from '#/config'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { Icon } from '#/components/icons'
import { PageHeader } from '#/components/layout/page-header'
import { SiteCard } from '#/components/sites/site-card'
import { buttonClasses } from '#/components/ui/button'
import { Segmented } from '#/components/ui/segmented'
import { EmptyState, ErrorState, Skeleton } from '#/components/ui/states'
import { useSites } from '#/data/queries'
import { OwnerOnly } from '#/components/ui/owner-only'

const searchSchema = z.object({
  status: z.enum(['all', 'verified', 'pending']).optional().catch(undefined),
})

export const Route = createFileRoute('/_app/sites/')({
  head: () => ({ meta: [{ title: `Sites · ${APP_NAME_PLAIN}` }] }),
  validateSearch: searchSchema,
  component: SitesPage,
})

function SitesPage() {
  const { status = 'all' } = Route.useSearch()
  const navigate = useNavigate()
  const sites = useSites()

  const all = sites.data ?? []
  const verified = all.filter((s) => s.status === 'verified')
  const pending = all.filter((s) => s.status === 'pending')
  const shown =
    status === 'verified' ? verified : status === 'pending' ? pending : all

  const summary = sites.data
    ? all.length === 0
      ? 'No sites yet.'
      : `${all.length} ${all.length === 1 ? 'site' : 'sites'}.${pending.length ? ` ${pending.length} ${pending.length === 1 ? 'is' : 'are'} waiting for ${pending.length === 1 ? 'its' : 'their'} DNS record.` : ''}`
    : 'Loading your sites.'

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Sites' }, { label: 'All sites' }]}
        title="Your sites."
        description={summary}
        actions={
          <>
            {sites.data && all.length > 0 ? (
              <Segmented
                label="Filter sites"
                value={status}
                onChange={(v) =>
                  void navigate({
                    to: '/sites',
                    search: { status: v },
                    replace: true,
                  })
                }
                options={[
                  { value: 'all', label: `All ${all.length}` },
                  { value: 'verified', label: `Verified ${verified.length}` },
                  { value: 'pending', label: `Pending ${pending.length}` },
                ]}
              />
            ) : null}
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
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading sites"
          className="grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] gap-6"
        >
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[300px] rounded-lg" />
          ))}
        </div>
      ) : sites.isError ? (
        <ErrorState onRetry={() => void sites.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState
          eyebrow="No sites yet"
          title="Add your first site"
          body="One script tag, one DNS record. Your first visitor shows up within seconds."
        >
          <OwnerOnly>
            <Link to="/sites/new" className={buttonClasses()}>
              <Icon name="plus" size={18} />
              Add site
            </Link>
          </OwnerOnly>
        </EmptyState>
      ) : (
        <div className="stagger grid grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] gap-6">
          {shown.map((s) => (
            <SiteCard key={s.id} site={s} />
          ))}
          {shown.length === 0 ? (
            <p className="col-span-full py-6 text-muted-strong">
              No {status} sites.
            </p>
          ) : null}
          <OwnerOnly>
            <Link
              to="/sites/new"
              className="relative flex min-h-[260px] flex-col items-center justify-center gap-3 overflow-hidden rounded-lg border-[1.5px] border-dashed border-input-border bg-[#fcfdfe] text-ink no-underline transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-hover"
            >
              <span className="flex size-11 items-center justify-center rounded-full bg-peach text-brown">
                <Icon name="plus" size={20} />
              </span>
              <span className="text-base font-semibold">Add another site</span>
              <span className="text-[13px] text-muted-strong">
                One script tag. One DNS record.
              </span>
            </Link>
          </OwnerOnly>
        </div>
      )}
    </>
  )
}
