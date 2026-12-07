import { APP_NAME_PLAIN } from '#/config'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { AuthCard } from '#/components/auth/auth-card'
import { LoginHero } from '#/components/auth/login-hero'
import { buttonClasses } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/states'
import { authClient } from '#/data/auth'

const searchSchema = z.object({
  token: z.string().optional().catch(undefined),
})

export const Route = createFileRoute('/join')({
  head: () => ({ meta: [{ title: `Join your team · ${APP_NAME_PLAIN}` }] }),
  validateSearch: searchSchema,
  component: JoinPage,
})

/** The page an invite link opens. Public: the token in the link is the invitation. */
function JoinPage() {
  const { token } = Route.useSearch()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const preview = useQuery({
    queryKey: ['invite', token],
    queryFn: () => authClient.previewInvite(token ?? ''),
    enabled: Boolean(token) && authClient.kind === 'api',
    retry: false,
    staleTime: Infinity,
  })

  const unavailable = !token || authClient.kind === 'mock' || preview.isError

  return (
    <main className="flex min-h-screen flex-wrap gap-6 bg-sky p-6 text-ink">
      <LoginHero />
      <section className="flex flex-1 basis-[520px] items-center justify-center px-2 py-6">
        {preview.data ? (
          <AuthCard
            mode="join"
            auth={authClient}
            invite={{ token: token ?? '', ...preview.data }}
            onModeChange={() => undefined}
            onComplete={() => {
              queryClient.clear()
              void navigate({ to: '/' })
            }}
          />
        ) : unavailable ? (
          <div
            role="alert"
            className="flex w-full max-w-[460px] flex-col gap-4 rounded-xl border border-brown/[0.06] bg-white p-9 shadow-[0_20px_50px_rgba(43,20,8,0.06)]"
          >
            <h1 className="text-[28px] leading-[1.15] font-medium tracking-[-0.7px]">
              This invite does not work.
            </h1>
            <p className="text-[15px] text-muted-strong">
              The link may have expired, been used already, or been cancelled.
              Ask the owner of the organization to send a new one.
            </p>
            <Link
              to="/login"
              className={buttonClasses({ variant: 'secondary' })}
            >
              Go to log in
            </Link>
          </div>
        ) : (
          <div
            role="status"
            aria-busy="true"
            aria-label="Checking your invite"
            className="flex w-full max-w-[460px] flex-col gap-4 rounded-xl border border-brown/[0.06] bg-white p-9"
          >
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        )}
      </section>
    </main>
  )
}
