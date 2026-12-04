import { Link } from '@tanstack/react-router'
import { cn } from '#/lib/cn'
import { Pill } from '../ui/pill'
import { Icon } from '../icons'
import { MenuContent, MenuItem, MenuRoot, MenuTrigger } from '../ui/dropdown'

export type NavKey = 'home' | 'sites' | 'events' | 'settings'

interface NavLinkDef {
  key: NavKey
  label: string
  to: '/' | '/sites' | '/events' | '/settings'
}

interface NavGroup {
  label: string
  links?: NavLinkDef[]
  soon?: string[]
}

export const NAV_GROUPS: NavGroup[] = [
  { label: 'Overview', links: [{ key: 'home', label: 'Home', to: '/' }] },
  {
    label: 'Sites',
    links: [
      { key: 'sites', label: 'Sites', to: '/sites' },
      { key: 'events', label: 'Custom events', to: '/events' },
      { key: 'settings', label: 'Settings', to: '/settings' },
    ],
  },
  { label: 'Coming soon', soon: ['API analytics'] },
]

/** Which nav item is active for a pathname. */
export function activeNavKey(pathname: string): NavKey | null {
  if (pathname === '/') return 'home'
  if (/^\/(sites\/[^/]+\/)?events\/?$/.test(pathname)) return 'events'
  if (/^\/(sites\/[^/]+\/)?settings\/?$/.test(pathname)) return 'settings'
  if (pathname.startsWith('/sites')) return 'sites'
  return null
}

interface NavListProps {
  active: NavKey | null
  onNavigate?: () => void
  /** Larger rows for the mobile menu. */
  mobile?: boolean
}

export function NavList({ active, onNavigate, mobile }: NavListProps) {
  return (
    <div className={cn('flex flex-col', mobile ? 'gap-1' : 'gap-[26px]')}>
      {NAV_GROUPS.map((g) => (
        <div key={g.label}>
          {/* The mobile menu drops the visible group labels (design); screen readers still get them. */}
          <div className={cn('eyebrow px-3 pb-2', mobile && 'sr-only-clip')}>
            {g.label}
          </div>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {g.links?.map((l) => {
              const on = active === l.key
              return (
                <li key={l.key}>
                  <Link
                    to={l.to}
                    onClick={onNavigate}
                    aria-current={on ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-3 rounded-md no-underline transition-[background,color,transform] duration-150 hover:text-brown active:scale-[0.98]',
                      mobile
                        ? 'h-[52px] px-3.5 text-2xl leading-[1.15] tracking-[-0.4px] hover:bg-[#f5f1ee]'
                        : 'h-10 px-3 text-[15px] leading-none hover:bg-white/60',
                      on ? 'font-semibold text-brown' : 'font-normal',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'size-1.5 flex-none rounded-full',
                        'bg-brown transition-transform duration-300 ease-[var(--n101-ease)]',
                        on ? 'scale-100' : 'scale-0',
                      )}
                    />
                    {l.label}
                  </Link>
                </li>
              )
            })}
            {g.soon?.map((s) => (
              <li key={s}>
                <div
                  aria-disabled="true"
                  className={cn(
                    'flex items-center gap-3 text-muted-strong',
                    mobile
                      ? 'h-[52px] px-3.5 text-2xl leading-[1.15] tracking-[-0.4px]'
                      : 'h-10 px-3 text-[15px]',
                  )}
                >
                  <span className="size-1.5 flex-none" />
                  <span>{s}</span>
                  <Pill variant="neutral" className="ml-auto h-5 bg-white/70">
                    Soon
                  </Pill>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export interface AccountInfo {
  org: string
  role: string
}

function initials(org: string): string {
  return org
    .split(/\s+/)
    .map((w) => w.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

export function AccountCard({
  account,
  onSignOut,
  mobile,
}: {
  account: AccountInfo | null
  onSignOut: () => void
  mobile?: boolean
}) {
  if (!account) {
    return (
      <div className="mt-4 flex flex-col gap-3 rounded-lg border border-brown/[0.06] bg-white p-4">
        <div>
          <div className="text-sm font-semibold">Exploring as guest</div>
          <div className="mt-0.5 text-[13px] text-muted-strong">
            Log in to see your own sites.
          </div>
        </div>
        <Link
          to="/login"
          className="inline-flex h-[34px] items-center justify-center rounded-sm border border-line bg-white px-3.5 text-[13px] font-medium no-underline"
        >
          Log in
        </Link>
      </div>
    )
  }
  return (
    <div
      className={cn(
        'mt-4 flex items-center gap-3 rounded-lg border border-brown/[0.06] bg-white p-3',
        mobile && 'mt-2.5 rounded-[14px] border-hairline bg-panel',
      )}
    >
      <div
        aria-hidden
        className="flex size-10 flex-none items-center justify-center rounded-full bg-brown text-sm font-medium text-white"
      >
        {initials(account.org)}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{account.org}</div>
        <div className="text-xs text-muted-strong">{account.role}</div>
      </div>
      <MenuRoot>
        <MenuTrigger
          aria-label="Account menu"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent text-muted-strong hover:bg-[#f1ece8] hover:text-brown"
        >
          <Icon name="chevronDown" size={16} />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem onSelect={onSignOut}>Sign out</MenuItem>
        </MenuContent>
      </MenuRoot>
    </div>
  )
}
