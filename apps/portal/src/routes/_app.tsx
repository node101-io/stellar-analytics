import { useQueryClient } from '@tanstack/react-query'
import {
  Outlet,
  createFileRoute,
  redirect,
  useNavigate,
} from '@tanstack/react-router'
import { AppShell } from '#/components/layout/app-shell'
import { MockSwitcher } from '#/components/layout/mock-switcher'
import { authClient, ensureSession, useSession } from '#/data/auth'

export const Route = createFileRoute('/_app')({
  // The session is known only to the browser (a cookie the server checks on every
  // call), so the app area renders client-side only.
  ssr: false,
  beforeLoad: async () => {
    if (!(await ensureSession())) throw redirect({ to: '/login' })
  },
  component: AppLayout,
})

function AppLayout() {
  const session = useSession()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return (
    <AppShell
      account={
        session
          ? {
              org: session.tenant.name,
              role: session.role === 'owner' ? 'Owner' : 'Member',
            }
          : null
      }
      onSignOut={() => {
        void authClient.logout().finally(() => {
          // The next person to sign in on this tab must not see this one's data.
          queryClient.clear()
          void navigate({ to: '/login' })
        })
      }}
      footerExtra={<MockSwitcher />}
    >
      <Outlet />
    </AppShell>
  )
}
