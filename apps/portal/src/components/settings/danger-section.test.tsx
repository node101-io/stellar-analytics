// @vitest-environment jsdom
import type { Site } from '@n101/schemas'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RepositoryProvider } from '#/data/provider'
import type { AnalyticsRepository } from '#/data/repository'
import { TooltipProvider } from '../ui/tooltip'
import { DangerSection } from './danger-section'

const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
const logout = vi.fn(() => Promise.resolve())
vi.mock('#/data/auth', () => ({ authClient: { logout: () => logout() } }))

const site: Site = {
  id: 's_1',
  key: 'st_abc12345',
  domain: 'shop.example.com',
  name: null,
  status: 'verified',
  createdAt: '2026-12-01',
  verificationToken: 't',
  firstEventAt: null,
  storedEvents: 0,
}

function repo(
  live: boolean,
  over: Partial<AnalyticsRepository> = {},
): AnalyticsRepository {
  const unused = () => Promise.reject(new Error('not used'))
  return {
    id: live ? 'danger-live' : 'danger-demo',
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
    inviteMember: unused,
    resendInvite: unused,
    changeRole: unused,
    removeMember: unused,
    regenerateSiteKey: unused,
    deleteSite: vi.fn(() => Promise.resolve()),
    eraseData: unused,
    deleteOrganization: vi.fn(() => Promise.resolve()),
    ...over,
  }
}

function setup(r: AnalyticsRepository) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RepositoryProvider repository={r}>
        <TooltipProvider>
          <DangerSection site={site} orgName="Aquila Finance" />
        </TooltipProvider>
      </RepositoryProvider>
    </QueryClientProvider>,
  )
}

/** Open a dialog, type the name it asks for, press its confirm button. */
async function confirmDialog(open: string, typed: string, action: string) {
  await userEvent.click(screen.getByRole('button', { name: open }))
  const dialog = await screen.findByRole('dialog')
  await userEvent.type(dialog.querySelector('input') as HTMLInputElement, typed)
  const buttons = Array.from(dialog.querySelectorAll('button'))
  const confirm = buttons.find((b) => b.textContent.trim() === action)
  if (!confirm) throw new Error('no confirm button')
  await userEvent.click(confirm)
}

beforeEach(() => {
  navigate.mockClear()
  logout.mockClear()
})

describe('DangerSection with the real service', () => {
  it('deletes the site with the domain as confirmation, then goes to the site list', async () => {
    const r = repo(true)
    setup(r)
    await confirmDialog('Delete site', 'shop.example.com', 'Delete site')
    await waitFor(() =>
      expect(r.deleteSite).toHaveBeenCalledWith('s_1', 'shop.example.com'),
    )
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/sites' }))
  })

  it('deletes the organization, signs out and goes to log in', async () => {
    const r = repo(true)
    setup(r)
    await confirmDialog(
      'Delete organization',
      'Aquila Finance',
      'Delete organization',
    )
    await waitFor(() =>
      expect(r.deleteOrganization).toHaveBeenCalledWith('Aquila Finance'),
    )
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/login' }))
    expect(logout).toHaveBeenCalled()
  })

  it('still goes to the site list when the page drops this section as the site disappears', async () => {
    // Real life: deleting the site makes the page re-render as "not found",
    // which unmounts this section while the request is still finishing.
    let unmount = () => undefined as void
    const r = repo(true, {
      deleteSite: vi.fn(() => {
        unmount()
        return Promise.resolve()
      }),
    })
    const view = setup(r)
    unmount = () => view.unmount()
    await confirmDialog('Delete site', 'shop.example.com', 'Delete site')
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/sites' }))
  })

  it('shows the reason and stays put when the service refuses', async () => {
    const r = repo(true, {
      deleteSite: vi.fn(() =>
        Promise.reject(new Error('Type the domain to confirm.')),
      ),
    })
    setup(r)
    await confirmDialog('Delete site', 'shop.example.com', 'Delete site')
    expect(await screen.findByText('Type the domain to confirm.')).toBeTruthy()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('does not enable the confirm button until the name matches', async () => {
    setup(repo(true))
    await userEvent.click(screen.getByRole('button', { name: 'Delete site' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Delete site',
    ) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    await userEvent.type(
      dialog.querySelector('input') as HTMLInputElement,
      'shop.example.co',
    )
    expect(confirm.disabled).toBe(true)
  })
})

describe('DangerSection in the demo', () => {
  it('only shows a note and calls nothing', async () => {
    const r = repo(false)
    setup(r)
    await confirmDialog('Delete site', 'shop.example.com', 'Delete site')
    expect(
      await screen.findByText('Demo: shop.example.com was not deleted.'),
    ).toBeTruthy()
    expect(r.deleteSite).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })
})
