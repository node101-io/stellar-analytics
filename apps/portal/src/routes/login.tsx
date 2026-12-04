import { APP_NAME_PLAIN } from '#/config'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AuthCard } from '#/components/auth/auth-card'
import type { AuthMode, AuthResult } from '#/components/auth/auth-card'
import { LoginHero } from '#/components/auth/login-hero'
import { useMockControls } from '#/data/mock-controls'
import { getSession, nameFromEmail, signIn } from '#/data/session'

const searchSchema = z.object({
  mode: z.enum(['login', 'signup']).optional().catch(undefined),
})

export const Route = createFileRoute('/login')({
  head: () => ({ meta: [{ title: `Log in · ${APP_NAME_PLAIN}` }] }),
  validateSearch: searchSchema,
  beforeLoad: () => {
    if (getSession()) throw redirect({ to: '/' })
  },
  component: LoginPage,
})

function LoginPage() {
  const { mode = 'login' } = Route.useSearch()
  const navigate = useNavigate()
  const mock = useMockControls()

  function complete(r: AuthResult) {
    if (r.mode === 'signup') {
      // Demo sign-up starts an empty account named after the project.
      mock?.startNewAccount({
        org: r.org ?? '',
        name: nameFromEmail(r.email),
        email: r.email,
      })
    } else {
      mock?.startSampleAccount()
    }
    signIn({ email: r.email, ...(r.org ? { org: r.org } : {}) })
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
          onModeChange={(m: AuthMode) =>
            void navigate({ to: '/login', search: { mode: m }, replace: true })
          }
          onComplete={complete}
        />
      </section>
    </main>
  )
}
