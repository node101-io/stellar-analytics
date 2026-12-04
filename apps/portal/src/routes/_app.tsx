import {
  Outlet,
  createFileRoute,
  redirect,
  useNavigate,
} from '@tanstack/react-router'
import { AppShell } from '#/components/layout/app-shell'
import { MockSwitcher } from '#/components/layout/mock-switcher'
import { getSession, signOut, useSession } from '#/data/session'

export const Route = createFileRoute('/_app')({
  // The fake session lives in the browser, so the app renders client-side only.
  // Real auth (post-MVP) moves this to server sessions and turns SSR back on.
  ssr: false,
  beforeLoad: () => {
    if (!getSession()) throw redirect({ to: '/login' })
  },
  component: AppLayout,
})

function AppLayout() {
  const session = useSession()
  const navigate = useNavigate()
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
        signOut()
        void navigate({ to: '/login' })
      }}
      footerExtra={<MockSwitcher />}
    >
      <Outlet />
    </AppShell>
  )
}
