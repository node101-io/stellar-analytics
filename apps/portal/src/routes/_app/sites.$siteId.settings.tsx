import { APP_NAME_PLAIN } from '#/config'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo } from 'react'
import { Icon } from '#/components/icons'
import { PageHeader } from '#/components/layout/page-header'
import { DangerSection } from '#/components/settings/danger-section'
import { ErasureSection } from '#/components/settings/erasure-section'
import { SiteSection } from '#/components/settings/site-section'
import { TeamSection } from '#/components/settings/team-section'
import { buttonClasses } from '#/components/ui/button'
import { ErrorState, Skeleton } from '#/components/ui/states'
import { useSession } from '#/data/auth'
import { useSite, useSites, useTenant } from '#/data/queries'
import { todayUtc } from '#/lib/date-range'
import { setLastSiteId } from '#/lib/last-site'

export const Route = createFileRoute('/_app/sites/$siteId/settings')({
  head: () => ({ meta: [{ title: `Settings · ${APP_NAME_PLAIN}` }] }),
  component: SettingsPage,
})

function SettingsPage() {
  const { siteId } = Route.useParams()
  const navigate = useNavigate()
  const site = useSite(siteId)
  const sites = useSites()
  const tenant = useTenant()
  const today = useMemo(() => todayUtc(), [])
  const session = useSession()
  // Owners manage the team, the site and the data; the service checks it too.
  const canManage = session?.role === 'owner'

  useEffect(() => {
    if (site.data) setLastSiteId(site.data.id)
  }, [site.data])

  if (site.isPending || sites.isPending || tenant.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading settings"
        className="flex flex-col gap-6"
      >
        <Skeleton className="h-16 w-1/3" />
        <Skeleton className="h-[360px] rounded-lg" />
        <Skeleton className="h-[260px] rounded-lg" />
      </div>
    )
  }
  if (site.isError || sites.isError || tenant.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void site.refetch()
          void sites.refetch()
          void tenant.refetch()
        }}
      />
    )
  }
  if (!site.data) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-h1">We could not find that site.</h1>
        <Link to="/sites" className={buttonClasses({ variant: 'secondary' })}>
          Back to your sites
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="mb-2 flex justify-end">
        {canManage ? (
          <a href="#invite" className={buttonClasses()}>
            <Icon name="plus" size={18} />
            Invite member
          </a>
        ) : null}
      </div>
      <PageHeader
        crumbs={[{ label: 'Sites', to: '/sites' }, { label: 'Settings' }]}
        title="Settings."
        description="Manage your site, your team and the data you store with us."
      />
      <div className="flex flex-col gap-6">
        <SiteSection
          site={site.data}
          sites={sites.data}
          canManage={canManage}
          onSelect={(id) =>
            void navigate({
              to: '/sites/$siteId/settings',
              params: { siteId: id },
            })
          }
        />
        <TeamSection
          members={tenant.data.members}
          canManage={canManage}
          {...(session ? { currentUserId: session.user.id } : {})}
        />
        {canManage ? (
          <>
            <ErasureSection key={site.data.id} site={site.data} today={today} />
            <DangerSection site={site.data} orgName={tenant.data.tenant.name} />
          </>
        ) : (
          <p className="m-0 text-sm text-muted-strong">
            Only owners can erase data or delete sites and the organization.
          </p>
        )}
      </div>
    </>
  )
}
