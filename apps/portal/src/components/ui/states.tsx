import type { ReactNode } from 'react'
import { cn } from '#/lib/cn'
import { Icon } from '../icons'
import { Button } from './button'
import { Card } from './card'

/** Shimmering placeholder block. Decorative; wrap groups with aria-busy. */
export function Skeleton({
  className,
  style,
}: {
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <div
      aria-hidden
      style={style}
      className={cn(
        'animate-shimmer rounded-md bg-[linear-gradient(90deg,var(--n101-skeleton-a)_0%,var(--n101-skeleton-b)_50%,var(--n101-skeleton-a)_100%)] bg-[length:200%_100%]',
        className,
      )}
    />
  )
}

/** Error with a retry button. Announced to screen readers. */
export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  className,
}: {
  title?: string
  message?: string
  onRetry?: () => void
  className?: string
}) {
  return (
    <Card
      role="alert"
      className={cn(
        'flex animate-fade-up items-start gap-4 border-danger-border',
        className,
      )}
    >
      <span className="flex size-10 flex-none items-center justify-center rounded-full bg-danger-hover text-danger">
        <Icon name="alert" size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold">{title}</p>
        <p className="mt-0.5 text-sm text-muted-strong">
          {message ??
            'We could not load this data. Your numbers are safe. Try again in a moment.'}
        </p>
        {onRetry ? (
          <Button
            variant="secondary"
            size="sm"
            icon="refresh"
            onClick={onRetry}
            className="mt-3"
          >
            Try again
          </Button>
        ) : null}
      </div>
    </Card>
  )
}

/** Sky-gradient empty state with display headline. */
export function EmptyState({
  eyebrow,
  title,
  body,
  children,
  className,
}: {
  eyebrow?: string
  title: ReactNode
  body?: string
  children?: ReactNode
  className?: string
}) {
  return (
    <section
      className={cn(
        'flex animate-fade-up flex-col items-start gap-3.5 rounded-lg bg-[linear-gradient(135deg,var(--n101-hero-from),var(--n101-hero-to))] px-10 py-10',
        className,
      )}
    >
      {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
      <h2
        className="font-display-hero max-w-[640px] text-[34px] text-brown"
        style={{ fontFamily: 'var(--n101-font)' }}
      >
        {title}
      </h2>
      {body ? <p className="max-w-[520px] text-base">{body}</p> : null}
      {children}
    </section>
  )
}
