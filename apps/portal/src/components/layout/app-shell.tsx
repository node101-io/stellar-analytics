import * as Dialog from '@radix-ui/react-dialog'
import { useRouterState } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { BUILT_BY, footerClaim } from '#/config'
import { Icon } from '../icons'
import { TooltipProvider } from '../ui/tooltip'
import { Logo } from './logo'
import type { AccountInfo } from './nav'
import { AccountCard, NavList, activeNavKey } from './nav'
import { Sidebar } from './sidebar'

interface AppShellProps {
  account: AccountInfo | null
  onSignOut: () => void
  children: ReactNode
  /** Extra footer content, e.g. the mock-data switcher. */
  footerExtra?: ReactNode
}

/**
 * Sky ground, sidebar on the left, one floating panel for content.
 * Below 860px the sidebar becomes a menu button in a top bar.
 */
export function AppShell({
  account,
  onSignOut,
  children,
  footerExtra,
}: AppShellProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const active = activeNavKey(pathname)
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <TooltipProvider>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className="flex min-h-screen bg-sky text-ink">
        <div className="hidden min-[860px]:block">
          <Sidebar active={active} account={account} onSignOut={onSignOut} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 items-center justify-between pr-4 pl-5 min-[860px]:hidden">
            <Logo />
            <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
              <Dialog.Trigger
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                className="flex size-11 cursor-pointer items-center justify-center rounded-md border border-brown/[0.08] bg-white"
              >
                <Icon name={menuOpen ? 'x' : 'menu'} size={20} />
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-20 bg-brown/40 data-[state=closed]:animate-overlay-out data-[state=open]:animate-overlay-in" />
                <Dialog.Content
                  aria-describedby={undefined}
                  className="fixed inset-x-3 top-16 z-30 flex flex-col gap-1 rounded-[20px] bg-white p-3 shadow-[0_20px_50px_rgba(43,20,8,0.25)] data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in"
                >
                  <Dialog.Title className="sr-only-clip">
                    Main menu
                  </Dialog.Title>
                  <nav aria-label="Main">
                    <NavList
                      active={active}
                      mobile
                      onNavigate={() => setMenuOpen(false)}
                    />
                  </nav>
                  <AccountCard account={account} onSignOut={onSignOut} mobile />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </header>

          <main
            id="main"
            tabIndex={-1}
            className="mx-3 mb-3 flex min-h-[calc(100vh-76px)] flex-1 animate-fade-up flex-col rounded-xl bg-panel px-4 pt-[22px] pb-7 min-[860px]:m-6 min-[860px]:ml-0 min-[860px]:min-h-[calc(100vh-48px)] min-[860px]:px-10 min-[860px]:pt-7 min-[860px]:pb-9"
          >
            {/* Keyed by path: moving to another page replays the entrance, filter changes do not. */}
            <div key={pathname} className="flex-1 animate-fade-up">
              {children}
            </div>
            <footer className="mt-10 flex flex-wrap justify-between gap-2.5 border-t border-hairline pt-5 text-[13px] text-muted-strong">
              <span>{footerClaim()}</span>
              {footerExtra}
              <span>{BUILT_BY}</span>
            </footer>
          </main>
        </div>
      </div>
    </TooltipProvider>
  )
}
