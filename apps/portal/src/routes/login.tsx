import { APP_NAME_PLAIN } from '#/config'
import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AuthCard } from '#/components/auth/auth-card'
import type { AuthResult } from '#/components/auth/auth-card'
import { LoginHero } from '#/components/auth/login-hero'
import { useMockControls } from '#/data/mock-controls'
import {
  DEMO_LOGIN,
  authClient,
  ensureSession,
  nameFromEmail,
} from '#/data/auth'

const searchSchema = z.object({
  mode: z.enum(['login', 'signup']).optional().catch(undefined),
})

export const Route = createFileRoute('/login')({
  head: () => ({ meta: [{ title: `Log in · ${APP_NAME_PLAIN}` }] }),
  validateSearch: searchSchema,
  beforeLoad: async () => {
    if (await ensureSession()) throw redirect({ to: '/' })
  },
  component: LoginPage,
})

function LoginPage() {
  const { mode = 'login' } = Route.useSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const mock = useMockControls()

  function complete(r: AuthResult) {
    // The demo keeps its sample data in the browser: a new account starts empty.
    if (r.mode === 'signup') {
      mock?.startNewAccount({
        org: r.org ?? '',
        name: nameFromEmail(r.email),
        email: r.email,
      })
    } else {
      mock?.startSampleAccount()
    }
    // Whatever was cached belongs to whoever used this tab before.
    queryClient.clear()
    void navigate({ to: '/' })
  }

  return (
    <main className="flex min-h-screen flex-wrap gap-6 bg-sky p-6 text-ink">
      <LoginHero />
      <section className="flex flex-1 basis-[520px] items-center justify-center px-2 py-6">
        <AuthCard
          // Remount on mode change so each mode starts at step 1 with clean fields.
          key={mode}
          mode={mode}
          auth={authClient}
          demo={DEMO_LOGIN}
          onModeChange={(m) =>
            void navigate({ to: '/login', search: { mode: m }, replace: true })
          }
          onComplete={complete}
        />
      </section>
    </main>
  )
}
