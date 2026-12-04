import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sites/$siteId/')({
  component: () => <p>dashboard (step 1.7)</p>,
})
