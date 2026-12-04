import { createFileRoute, redirect } from '@tanstack/react-router'

// Sidebar entry. Resolves to the current site's events page (wired in step 1.8).
export const Route = createFileRoute('/_app/events')({
  beforeLoad: () => {
    throw redirect({ to: '/sites' })
  },
})
