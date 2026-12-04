import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sites/$siteId/events')({
  component: () => <p>events (step 1.8)</p>,
})
