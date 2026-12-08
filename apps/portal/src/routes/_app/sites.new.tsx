import { APP_NAME_PLAIN } from '#/config'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AddSiteFlow } from '#/components/sites/add-site-flow'
import type { AddSiteStep } from '#/components/sites/add-site-flow'
import { PageHeader } from '#/components/layout/page-header'
import { buttonClasses } from '#/components/ui/button'
import { useIsOwner } from '#/components/ui/owner-only'

const searchSchema = z.object({
  site: z.string().optional().catch(undefined),
  step: z.enum(['domain', 'install', 'verify']).optional().catch(undefined),
})

export const Route = createFileRoute('/_app/sites/new')({
  head: () => ({ meta: [{ title: `Add site · ${APP_NAME_PLAIN}` }] }),
  validateSearch: searchSchema,
  component: AddSitePage,
})

function AddSitePage() {
  const { site, step } = Route.useSearch()
  const navigate = useNavigate()
  const owner = useIsOwner()
  // A site id in the URL means we are past the domain step.
  const current: AddSiteStep = site
    ? step === 'verify'
      ? 'verify'
      : 'install'
    : 'domain'

  if (!owner) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-h1">Only owners can add sites.</h1>
        <p className="m-0 max-w-[520px] text-muted-strong">
          You are signed in as a read-only member. Ask an owner of the
          organization to add the site.
        </p>
        <Link to="/sites" className={buttonClasses({ variant: 'secondary' })}>
          Back to your sites
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="mb-2 flex justify-end">
        <Link to="/sites" className={buttonClasses({ variant: 'secondary' })}>
          Cancel
        </Link>
      </div>
      <PageHeader
        crumbs={[{ label: 'Sites', to: '/sites' }, { label: 'Add site' }]}
        title="Add your site."
        emphasis="See your first visitor in 2 minutes."
      />
      <AddSiteFlow
        siteId={site}
        step={current}
        onStep={(s, id) =>
          void navigate({
            to: '/sites/new',
            search: s === 'domain' ? {} : { site: id ?? site, step: s },
          })
        }
      />
    </>
  )
}
