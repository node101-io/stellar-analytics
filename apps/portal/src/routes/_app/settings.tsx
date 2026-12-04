import { createFileRoute, redirect } from '@tanstack/react-router'

// Sidebar entry. Resolves to the current site's settings page (wired in step 1.8).
export const Route = createFileRoute('/_app/settings')({
  beforeLoad: () => {
    throw redirect({ to: '/sites' })
  },
})
