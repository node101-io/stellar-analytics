import { APP_NAME_PLAIN } from '#/config'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AddSiteFlow } from '#/components/sites/add-site-flow'
import type { AddSiteStep } from '#/components/sites/add-site-flow'
import { PageHeader } from '#/components/layout/page-header'
import { buttonClasses } from '#/components/ui/button'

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
  // A site id in the URL means we are past the domain step.
  const current: AddSiteStep = site
    ? step === 'verify'
      ? 'verify'
      : 'install'
    : 'domain'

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
