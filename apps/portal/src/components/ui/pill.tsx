import type { ReactNode } from 'react'
import { cn } from '#/lib/cn'

export type PillVariant = 'ok' | 'warn' | 'neutral' | 'dark' | 'sky'

const variants: Record<PillVariant, string> = {
  ok: 'bg-ok-bg text-ok-text',
  warn: 'bg-warn-bg text-warn-text',
  neutral: 'bg-neutral-bg text-neutral-text',
  dark: 'bg-brown text-white',
  sky: 'bg-gray-soft text-sky-text',
}

const dots: Partial<Record<PillVariant, string>> = {
  ok: 'bg-ok-dot',
  warn: 'bg-warn-dot',
}

interface PillProps {
  variant?: PillVariant
  /** Show the leading status dot (ok and warn only). */
  dot?: boolean
  className?: string
  /** `sm` is the compact pill used inside menus and selects. */
  size?: 'md' | 'sm'
  /** Native tooltip, for extra context on hover. */
  title?: string
  children: ReactNode
}

/** Status is always colour plus a word, never colour alone. */
export function Pill({
  variant = 'neutral',
  dot,
  className,
  size = 'md',
  title,
  children,
}: PillProps) {
  const dotClass = dots[variant]
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium tracking-[0.08em] whitespace-nowrap uppercase',
        size === 'sm'
          ? 'h-5 px-2 text-[10px]'
          : 'h-[22px] px-[9px] text-[11px]',
        variants[variant],
        className,
      )}
    >
      {dot && dotClass ? (
        <span
          aria-hidden
          className={cn('size-[7px] flex-none rounded-full', dotClass)}
        />
      ) : null}
      {children}
    </span>
  )
}

/** Orange dot with an expanding ring, for "listening" states. */
export function PulseDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative inline-block size-2.5 flex-none rounded-full bg-chart',
        "after:absolute after:-inset-1 after:animate-pulse-ring after:rounded-full after:border-2 after:border-chart after:opacity-0 after:content-['']",
        className,
      )}
    />
  )
}
