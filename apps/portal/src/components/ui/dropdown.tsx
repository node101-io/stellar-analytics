import * as Menu from '@radix-ui/react-dropdown-menu'
import { cn } from '#/lib/cn'
import type { IconName } from '../icons'
import { Icon } from '../icons'

export interface DropdownOption<T extends string> {
  value: T
  label: string
}

interface DropdownSelectProps<T extends string> {
  label: string
  options: Array<DropdownOption<T>>
  value: T
  onChange: (value: T) => void
  icon?: IconName
  className?: string
}

/**
 * Select-like menu. Keyboard: Enter/Space/ArrowDown open, arrows move,
 * Enter picks, Escape closes (all from Radix).
 */
export function DropdownSelect<T extends string>({
  label,
  options,
  value,
  onChange,
  icon,
  className,
}: DropdownSelectProps<T>) {
  const current = options.find((o) => o.value === value)
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`${label}: ${current?.label ?? ''}`}
        className={cn(
          'group inline-flex h-[42px] cursor-pointer items-center gap-2.5 rounded-md border border-line bg-white px-3.5 text-sm font-medium transition-colors duration-150 hover:border-line-hover',
          className,
        )}
      >
        {icon ? <Icon name={icon} size={18} /> : null}
        <span>{current?.label}</span>
        <Icon
          name="chevronDown"
          size={16}
          className="flex-none transition-transform group-data-[state=open]:rotate-180"
        />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="start"
          sideOffset={6}
          className="z-40 min-w-[220px] origin-[var(--radix-dropdown-menu-content-transform-origin)] rounded-[14px] border border-menu-border bg-white p-1.5 shadow-menu data-[state=closed]:animate-menu-out data-[state=open]:animate-menu-in"
        >
          <Menu.RadioGroup
            value={value}
            onValueChange={(v) => onChange(v as T)}
          >
            {options.map((o) => (
              <Menu.RadioItem
                key={o.value}
                value={o.value}
                className="flex h-[38px] cursor-pointer items-center justify-between gap-3 rounded-[9px] px-3 text-sm outline-none transition-colors duration-100 data-[highlighted]:bg-[#f5f1ee] data-[state=checked]:font-semibold"
              >
                {o.label}
                <Menu.ItemIndicator>
                  <Icon name="check" size={16} />
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

export const MenuRoot = Menu.Root
export const MenuTrigger = Menu.Trigger

export function MenuContent({
  children,
  align = 'end',
}: {
  children: React.ReactNode
  align?: 'start' | 'end'
}) {
  return (
    <Menu.Portal>
      <Menu.Content
        align={align}
        sideOffset={6}
        className="z-40 min-w-[200px] origin-[var(--radix-dropdown-menu-content-transform-origin)] rounded-[14px] border border-menu-border bg-white p-1.5 shadow-menu data-[state=closed]:animate-menu-out data-[state=open]:animate-menu-in"
      >
        {children}
      </Menu.Content>
    </Menu.Portal>
  )
}

export function MenuItem({
  children,
  onSelect,
  danger,
}: {
  children: React.ReactNode
  onSelect?: () => void
  danger?: boolean
}) {
  return (
    <Menu.Item
      onSelect={onSelect}
      className={cn(
        'flex h-[38px] cursor-pointer items-center gap-3 rounded-[9px] px-3 text-sm outline-none transition-colors duration-100 data-[highlighted]:bg-[#f5f1ee]',
        danger && 'text-danger',
      )}
    >
      {children}
    </Menu.Item>
  )
}
