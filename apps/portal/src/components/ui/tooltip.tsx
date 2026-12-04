import * as RadixTooltip from '@radix-ui/react-tooltip'
import type { ReactNode } from 'react'
import { cn } from '#/lib/cn'
import { Icon } from '../icons'

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={150} skipDelayDuration={300}>
      {children}
    </RadixTooltip.Provider>
  )
}

interface TooltipProps {
  content: string
  children: ReactNode
}

/** Wraps a focusable element. Opens on hover and on keyboard focus. */
export function Tooltip({ content, children }: TooltipProps) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          side="top"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 max-w-[248px] animate-tooltip-in rounded-sm bg-brown px-3 py-2.5 text-left text-xs leading-[1.45] font-normal tracking-normal text-white normal-case shadow-tooltip"
        >
          {content}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  )
}

/** The small "?" next to a metric label. The tip text is also its accessible name. */
export function InfoTip({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  return (
    <Tooltip content={text}>
      <button
        type="button"
        aria-label={text}
        className={cn(
          'inline-flex size-[18px] flex-none cursor-help items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted hover:text-brown focus-visible:text-brown',
          className,
        )}
      >
        <Icon name="help" size={14} />
      </button>
    </Tooltip>
  )
}
