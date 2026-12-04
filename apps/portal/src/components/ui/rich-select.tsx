import * as Menu from '@radix-ui/react-dropdown-menu'
import type { ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '#/lib/cn'
import { Icon } from '../icons'

export interface RichOption<T extends string> {
  value: T
  /** Row content (dot, text, pill ...). The check mark is added for you. */
  content: ReactNode
  /** Align content to the top, for options with a description. */
  top?: boolean
}

interface RichSelectProps<T extends string> {
  /** Visible label text above the control. */
  label: string
  /** What the closed button shows (dot, pill ...). */
  trigger: ReactNode
  options: Array<RichOption<T>>
  value: T
  onChange: (value: T) => void
  /** Small caps heading inside the menu. */
  header?: string
  /** Extra rows after a separator, e.g. an "Add site" link. Wrap in <RichSelectAction>. */
  footer?: ReactNode
  /** Menu width in px. Default: same as the button. */
  menuWidth?: number
  align?: 'start' | 'end'
  /** Hide the label visually (the accessible name stays). */
  hideLabel?: boolean
  className?: string
}

const rowClass =
  'flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-[9px] text-left text-sm text-ink no-underline outline-none transition-colors duration-100 data-[highlighted]:bg-[#f5f1ee] data-[highlighted]:text-brown'

/**
 * Select with rich rows: status dots, pills, descriptions, a header and a
 * footer action. Built on the Radix menu, so arrows, Enter, Escape, typeahead
 * and focus return come for free.
 */
export function RichSelect<T extends string>({
  label,
  trigger,
  options,
  value,
  onChange,
  header,
  footer,
  menuWidth,
  align = 'start',
  hideLabel,
  className,
}: RichSelectProps<T>) {
  const labelId = useId()
  const valueId = useId()
  return (
    <div className={className}>
      <span
        id={labelId}
        className={cn(
          'mb-1.5 block text-[13px] font-medium',
          hideLabel && 'sr-only-clip',
        )}
      >
        {label}
      </span>
      <Menu.Root>
        <Menu.Trigger
          // Named from the visible label plus the visible value, so what is read matches what is seen.
          aria-labelledby={`${labelId} ${valueId}`}
          className="group flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-md border border-input-border bg-white px-3.5 text-left text-[15px] transition-[border-color,box-shadow] duration-150 hover:border-muted-strong data-[state=open]:border-brown data-[state=open]:shadow-[0_0_0_3px_rgba(43,20,8,0.08)]"
        >
          <span id={valueId} className="flex min-w-0 items-center gap-2.5">
            {trigger}
          </span>
          <Icon
            name="chevronDown"
            size={16}
            className="ml-auto text-muted-strong transition-transform duration-150 group-data-[state=open]:rotate-180 group-data-[state=open]:text-brown"
          />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            align={align}
            sideOffset={6}
            collisionPadding={12}
            style={{
              width: menuWidth ?? 'var(--radix-dropdown-menu-trigger-width)',
              maxWidth: 'calc(100vw - 24px)',
            }}
            className="z-40 origin-[var(--radix-dropdown-menu-content-transform-origin)] rounded-[14px] border border-menu-border bg-white p-1.5 shadow-[0_1px_2px_rgba(43,20,8,0.06),0_16px_40px_rgba(43,20,8,0.14)] data-[state=closed]:animate-menu-out data-[state=open]:animate-menu-in"
          >
            {header ? (
              <Menu.Label className="px-2.5 pt-2 pb-1.5 text-[11px] font-medium tracking-[0.12em] text-muted uppercase">
                {header}
              </Menu.Label>
            ) : null}
            <Menu.RadioGroup
              value={value}
              onValueChange={(v) => onChange(v as T)}
            >
              {options.map((o) => (
                <Menu.RadioItem
                  key={o.value}
                  value={o.value}
                  className={cn(
                    rowClass,
                    'data-[state=checked]:bg-neutral-bg',
                    o.top && 'items-start',
                  )}
                >
                  {o.content}
                  <span className="ml-auto w-4 flex-none self-center">
                    <Menu.ItemIndicator>
                      <Icon name="check" size={16} className="text-brown" />
                    </Menu.ItemIndicator>
                  </span>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
            {footer ? (
              <>
                <Menu.Separator className="mx-1 my-1.5 h-px bg-row-line" />
                {footer}
              </>
            ) : null}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </div>
  )
}

/** A link or button row for a RichSelect footer. Pass an element with `asChild` semantics (e.g. a router Link). */
export function RichSelectAction({ children }: { children: ReactNode }) {
  return (
    <Menu.Item asChild className={rowClass}>
      {children}
    </Menu.Item>
  )
}
