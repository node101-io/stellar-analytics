import type { Site } from '@n101/schemas'

export interface GetStartedStep {
  id: 'account' | 'site' | 'verify' | 'event'
  title: string
  description: string
  done: boolean
}

/** The four onboarding steps, derived from what exists. Pure, so it is easy to test. */
export function getStartedSteps(sites: Site[]): GetStartedStep[] {
  const added = sites.length > 0
  const verified = sites.some((s) => s.status === 'verified')
  const firstEvent = sites.some((s) => s.firstEventAt !== null)
  return [
    {
      id: 'account',
      title: 'Create your account',
      description: 'Email, password and an authenticator app (TOTP).',
      done: true, // viewing the app means you have one
    },
    {
      id: 'site',
      title: 'Add your site',
      description: 'Enter the domain you want to measure.',
      done: added,
    },
    {
      id: 'verify',
      title: 'Verify your domain (DNS TXT)',
      description: 'Add one TXT record at your DNS provider.',
      done: verified,
    },
    {
      id: 'event',
      title: 'Receive your first event',
      description: 'Open your site once. We will catch it here.',
      done: firstEvent,
    },
  ]
}

export function progressText(done: number, total: number): string {
  if (done >= total) return 'All set. Your sites are reporting.'
  const left = total - done
  return left >= 3 ? 'About 2 minutes left.' : 'About 1 minute left.'
}
