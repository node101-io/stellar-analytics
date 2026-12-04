import type { ReactNode } from 'react'
import { cn } from '#/lib/cn'
import { Icon } from '../icons'
import { Pill } from './pill'

interface ChecklistRowProps {
  title: string
  description: string
  done: boolean
  /** Action shown on the right for a step that is not done. */
  action?: ReactNode
  last?: boolean
}

export function ChecklistRow({
  title,
  description,
  done,
  action,
  last,
}: ChecklistRowProps) {
  return (
    <li
      className={cn(
        'grid grid-cols-[22px_1fr_auto] items-center gap-4 py-4',
        !last && 'border-b border-row-line',
      )}
    >
      {done ? (
        <span
          aria-hidden
          className="flex size-[22px] animate-pop items-center justify-center rounded-md bg-ok-text text-white"
        >
          <Icon name="check" size={14} />
        </span>
      ) : (
        <span
          aria-hidden
          className="size-[22px] rounded-md border-[1.5px] border-input-border bg-white"
        />
      )}
      <div>
        <div className="text-[15px] font-semibold">
          {title}
          <span className="sr-only-clip">
            {done ? ' (done)' : ' (not done)'}
          </span>
        </div>
        <div className="text-sm text-muted-strong">{description}</div>
      </div>
      {done ? <Pill variant="ok">Done</Pill> : (action ?? null)}
    </li>
  )
}
