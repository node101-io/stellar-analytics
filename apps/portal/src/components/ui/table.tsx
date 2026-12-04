import type {
  HTMLAttributes,
  ReactNode,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react'
import { cn } from '#/lib/cn'
import { Icon } from '../icons'

interface TableProps {
  /** Accessible name for the scroll region. */
  label: string
  children: ReactNode
  className?: string
  maxHeight?: number
}

/**
 * Table in a keyboard-focusable scroll region (so wide tables can be scrolled
 * without a mouse). Use with THead, TBody, Tr, Th, SortTh, Td.
 */
export function Table({ label, children, className, maxHeight }: TableProps) {
  return (
    <div
      role="region"
      tabIndex={0}
      aria-label={label}
      style={maxHeight ? { maxHeight } : undefined}
      className={cn('overflow-auto', className)}
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        {children}
      </table>
    </div>
  )
}

export const THead = (p: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead {...p} />
)
export const TBody = (p: HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody {...p} />
)

export function Tr({
  className,
  ...rest
}: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn('group', className)} {...rest} />
}

const thClass =
  'sticky top-0 z-[2] whitespace-nowrap border-b border-hairline bg-white px-3 py-2.5 text-left text-[11px] font-medium tracking-[0.1em] text-muted-strong uppercase'

export function Th({
  className,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th scope="col" className={cn(thClass, className)} {...rest} />
}

export type SortDirection = 'asc' | 'desc'

interface SortThProps {
  children: ReactNode
  active: boolean
  direction: SortDirection
  onSort: () => void
  align?: 'left' | 'right'
}

/** Sortable column header: a real button inside the th, with aria-sort. */
export function SortTh({
  children,
  active,
  direction,
  onSort,
  align = 'left',
}: SortThProps) {
  return (
    <th
      scope="col"
      aria-sort={
        active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'
      }
      className={cn(thClass, align === 'right' && 'text-right')}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          'inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11px] font-medium tracking-[0.1em] uppercase',
          active ? 'text-brown' : 'text-muted-strong hover:text-brown',
        )}
      >
        {children}
        {active ? (
          <Icon
            name={direction === 'asc' ? 'arrowUp' : 'arrowDown'}
            size={12}
          />
        ) : null}
      </button>
    </th>
  )
}

export function Td({
  className,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'border-b border-row-line px-3 py-3.5 align-middle group-hover:bg-row-hover',
        className,
      )}
      {...rest}
    />
  )
}
