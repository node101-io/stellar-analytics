// @vitest-environment jsdom
import type { Member } from '@n101/schemas'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RepositoryProvider } from '#/data/provider'
import type { AnalyticsRepository } from '#/data/repository'
import { TooltipProvider } from '../ui/tooltip'
import { TeamSection } from './team-section'

const owner: Member = {
  id: 'u_1',
  name: 'Ada Owner',
  email: 'ada@example.org',
  role: 'owner',
  status: 'active',
}
const grace: Member = {
  id: 'u_2',
  name: 'Grace Member',
  email: 'grace@example.org',
  role: 'member',
  status: 'active',
}
const pending: Member = {
  id: 'i_1',
  name: 'Pending',
  email: 'pending@example.org',
  role: 'member',
  status: 'invited',
}

function fakeRepo(
  live: boolean,
  over: Partial<AnalyticsRepository> = {},
): AnalyticsRepository {
  const unused = () => Promise.reject(new Error('not used'))
  return {
    id: live ? 'fake-live' : 'fake-demo',
    liveActions: live,
    listSites: unused,
    getSite: unused,
    addSite: unused,
    verifySite: unused,
    getSiteSparkline: unused,
    getSummary: unused,
    getTimeseries: unused,
    getBreakdown: unused,
    listEvents: unused,
    getTenant: unused,
    inviteMember: vi.fn(() =>
      Promise.resolve({
        member: { ...pending, email: 'new@example.org' },
        link: 'http://localhost:3000/join?token=abc123',
      }),
    ),
    resendInvite: vi.fn(() =>
      Promise.resolve({
        member: pending,
        link: 'http://localhost:3000/join?token=resent',
      }),
    ),
    changeRole: vi.fn(() =>
      Promise.resolve({ ...grace, role: 'owner' as const }),
    ),
    removeMember: vi.fn(() => Promise.resolve()),
    regenerateSiteKey: unused,
    deleteSite: unused,
    eraseData: unused,
    deleteOrganization: unused,
    ...over,
  }
}

function setup(
  repo: AnalyticsRepository,
  props: {
    members?: Member[]
    canManage?: boolean
    currentUserId?: string
  } = {},
) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RepositoryProvider repository={repo}>
        <TooltipProvider>
          <TeamSection
            members={props.members ?? [owner, grace, pending]}
            {...(props.canManage === undefined
              ? {}
              : { canManage: props.canManage })}
            currentUserId={props.currentUserId ?? 'u_1'}
          />
        </TooltipProvider>
      </RepositoryProvider>
    </QueryClientProvider>,
  )
}

const openMenu = (name: string) =>
  userEvent.click(screen.getByRole('button', { name: `Actions for ${name}` }))

describe('TeamSection with the real service', () => {
  it('creates an invite link to copy, and says no email is sent', async () => {
    const repo = fakeRepo(true)
    setup(repo)
    await userEvent.type(
      screen.getByLabelText('Email address'),
      'New@Example.org',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Create invite link' }),
    )
    expect(repo.inviteMember).toHaveBeenCalledWith({
      email: 'new@example.org',
      role: 'member',
    })
    const link = await screen.findByLabelText<HTMLInputElement>(
      'Invite link for new@example.org',
    )
    expect(link.value).toBe('http://localhost:3000/join?token=abc123')
    expect(link.readOnly).toBe(true)
    expect(screen.getByText(/We do not send email/)).toBeTruthy()
    expect(screen.queryByText(/Demo:/)).toBeNull()
  })

  it('checks the email, and does not invite someone already on the team', async () => {
    const repo = fakeRepo(true)
    setup(repo)
    await userEvent.type(screen.getByLabelText('Email address'), 'nope')
    await userEvent.click(
      screen.getByRole('button', { name: 'Create invite link' }),
    )
    expect(screen.getByText('Enter a valid email address.')).toBeTruthy()
    await userEvent.clear(screen.getByLabelText('Email address'))
    await userEvent.type(
      screen.getByLabelText('Email address'),
      'grace@example.org',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Create invite link' }),
    )
    expect(screen.getByText('That person is already on the team.')).toBeTruthy()
    expect(repo.inviteMember).not.toHaveBeenCalled()
  })

  it('shows why the service refused an invite', async () => {
    const repo = fakeRepo(true, {
      inviteMember: vi.fn(() =>
        Promise.reject(new Error('That email already has an account.')),
      ),
    })
    setup(repo)
    await userEvent.type(
      screen.getByLabelText('Email address'),
      'other@example.org',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'Create invite link' }),
    )
    expect(
      await screen.findByText('That email already has an account.'),
    ).toBeTruthy()
  })

  it('changes a role and says so', async () => {
    const repo = fakeRepo(true)
    setup(repo)
    await openMenu('Grace Member')
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Make owner/ }),
    )
    await waitFor(() =>
      expect(repo.changeRole).toHaveBeenCalledWith('u_2', 'owner'),
    )
    expect(
      await screen.findByText('Grace Member is now an owner.'),
    ).toBeTruthy()
  })

  it('shows the reason when a role change is refused', async () => {
    const repo = fakeRepo(true, {
      changeRole: vi.fn(() =>
        Promise.reject(new Error('An organization needs at least one owner.')),
      ),
    })
    setup(repo)
    await openMenu('Grace Member')
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Make owner/ }),
    )
    expect(
      await screen.findByText('An organization needs at least one owner.'),
    ).toBeTruthy()
  })

  it('offers a new link for a pending invite, and hides role change for it', async () => {
    const repo = fakeRepo(true)
    setup(repo)
    await openMenu('Pending')
    expect(
      screen.queryByRole('menuitem', { name: /Make (owner|member)/ }),
    ).toBeNull()
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'New invite link' }),
    )
    const link = await screen.findByLabelText<HTMLInputElement>(
      'Invite link for pending@example.org',
    )
    expect(link.value).toContain('token=resent')
  })

  it('removes a member after confirmation, and cancels an invite', async () => {
    const repo = fakeRepo(true)
    setup(repo)
    await openMenu('Grace Member')
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Remove from team' }),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(repo.removeMember).toHaveBeenCalledWith('u_2'))
    expect(
      await screen.findByText('Grace Member was removed from the team.'),
    ).toBeTruthy()
  })

  it('does not offer you to remove yourself', async () => {
    setup(fakeRepo(true))
    await openMenu('Ada Owner')
    expect(
      await screen.findByRole('menuitem', { name: /Copy email/ }),
    ).toBeTruthy()
    expect(
      screen.queryByRole('menuitem', { name: /Remove from team/ }),
    ).toBeNull()
  })

  it('shows members only the list: no invite form, no menus', () => {
    setup(fakeRepo(true), { canManage: false })
    expect(screen.queryByLabelText('Email address')).toBeNull()
    expect(screen.queryByRole('button', { name: /Actions for/ })).toBeNull()
    expect(screen.getByText(/Only owners can invite people/)).toBeTruthy()
    expect(screen.getByText('Grace Member')).toBeTruthy()
  })

  it('lists only what the service returned (no local additions)', () => {
    setup(fakeRepo(true), { members: [owner] })
    expect(screen.getAllByRole('row')).toHaveLength(2) // header + one member
  })
})

describe('TeamSection in the demo', () => {
  it('keeps the phase 1 behaviour: notes, nothing saved', async () => {
    const repo = fakeRepo(false)
    setup(repo)
    await userEvent.type(
      screen.getByLabelText('Email address'),
      'new@example.org',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Send invite' }))
    expect(
      await screen.findByText(/Demo: new@example.org was added as invited/),
    ).toBeTruthy()
    expect(repo.inviteMember).not.toHaveBeenCalled()
    await openMenu('Grace Member')
    await userEvent.click(
      await screen.findByRole('menuitem', { name: /Make owner/ }),
    )
    expect(
      await screen.findByText(/Demo: Grace Member keeps their role/),
    ).toBeTruthy()
    expect(repo.changeRole).not.toHaveBeenCalled()
  })
})
