import type { ReactNode } from 'react'
import { useId } from 'react'
import { cn } from '#/lib/cn'

/** Settings block: title and description on the left, controls on the right. */
export function SettingsSection({
  title,
  description,
  children,
  danger,
  id,
}: {
  title: string
  description: string
  children: ReactNode
  danger?: boolean
  id?: string
}) {
  const headingId = useId()
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn(
        'grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-x-12 gap-y-6 rounded-lg border p-8',
        danger
          ? 'border-danger-border bg-[#fffaf7]'
          : 'border-hairline bg-card',
      )}
    >
      <div className="max-w-[320px]">
        <h2
          id={headingId}
          className={cn(
            'text-lg font-semibold tracking-[-0.2px]',
            danger && 'text-danger',
          )}
        >
          {title}
        </h2>
        <p className="mt-1.5 text-sm text-muted-strong">{description}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-5 [grid-column:span_2]">
        {children}
      </div>
    </section>
  )
}

/** Inline result of an action (or of a preview in the demo). Announced to screen readers. */
export function DemoNotice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="animate-notice-in rounded-md border border-data-border bg-data-card px-4 py-3 text-sm text-neutral-text"
    >
      {children}
    </p>
  )
}

/** An error from the service, in the words it gave. Announced to screen readers. */
export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-[13px] text-danger">
      {children}
    </p>
  )
}

export const errorText = (err: unknown): string =>
  err instanceof Error ? err.message : 'Something went wrong. Try again.'
