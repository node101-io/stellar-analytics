import { createFileRoute } from '@tanstack/react-router'
import { SiteRedirect } from '#/components/site-redirect'

// Sidebar entry: resolves to the current site's settings page.
export const Route = createFileRoute('/_app/settings')({
  component: () => <SiteRedirect to="/sites/$siteId/settings" />,
})
