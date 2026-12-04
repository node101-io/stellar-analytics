import { createFileRoute } from '@tanstack/react-router'
import { SiteRedirect } from '#/components/site-redirect'

// Sidebar entry: resolves to the current site's events page.
export const Route = createFileRoute('/_app/events')({
  component: () => <SiteRedirect to="/sites/$siteId/events" />,
})
