import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/sites/new')({
  component: () => <p>add site (step 1.6)</p>,
})
