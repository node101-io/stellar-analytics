import { Link, Navigate } from '@tanstack/react-router'
import { useSites } from '#/data/queries'
import { getLastSiteId } from '#/lib/last-site'
import { buttonClasses } from './ui/button'
import { ErrorState, Skeleton } from './ui/states'
import { OwnerOnly } from '#/components/ui/owner-only'

/**
 * Target of the sidebar entries "Custom events" and "Settings": go to the site
 * the user looked at last, else the first site, else the sites page.
 */
export function SiteRedirect({
  to,
}: {
  to: '/sites/$siteId/events' | '/sites/$siteId/settings'
}) {
  const sites = useSites()
  if (sites.isPending) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-24" />
      </div>
    )
  }
  if (sites.isError) return <ErrorState onRetry={() => void sites.refetch()} />
  const list = sites.data
  const last = getLastSiteId()
  const target =
    list.find((s) => s.id === last) ??
    list.find((s) => s.status === 'verified') ??
    list[0]
  if (!target) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-h1">Add a site first.</h1>
        <p className="text-muted-strong">
          This page is per site, and you have none yet.
        </p>
        <OwnerOnly>
          <Link to="/sites/new" className={buttonClasses()}>
            Add site
          </Link>
        </OwnerOnly>
      </div>
    )
  }
  return <Navigate to={to} params={{ siteId: target.id }} replace />
}
