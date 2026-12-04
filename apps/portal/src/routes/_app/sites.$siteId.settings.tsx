import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sites/$siteId/settings')({
  component: () => <p>settings (step 1.8)</p>,
})
