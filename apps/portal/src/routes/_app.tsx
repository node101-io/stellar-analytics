import { Outlet, createFileRoute } from '@tanstack/react-router'
import { AppShell } from '#/components/layout/app-shell'

export const Route = createFileRoute('/_app')({
  component: AppLayout,
})

function AppLayout() {
  return (
    <AppShell
      account={{ org: 'Aquila Finance', role: 'Owner' }}
      onSignOut={() => undefined}
    >
      <Outlet />
    </AppShell>
  )
}
