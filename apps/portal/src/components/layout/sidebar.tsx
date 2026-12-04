import { Logo } from './logo'
import type { AccountInfo, NavKey } from './nav'
import { AccountCard, NavList } from './nav'

interface SidebarProps {
  active: NavKey | null
  account: AccountInfo | null
  onSignOut: () => void
}

/** Desktop sidebar, 248px, sits on the sky ground. */
export function Sidebar({ active, account, onSignOut }: SidebarProps) {
  return (
    <nav
      aria-label="Main"
      className="sticky top-0 flex h-screen w-[248px] flex-none flex-col self-start bg-sky px-5 pt-7 pb-5 text-ink"
    >
      <div className="px-3 pb-[30px]">
        <Logo />
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <NavList active={active} />
      </div>
      <AccountCard account={account} onSignOut={onSignOut} />
    </nav>
  )
}
