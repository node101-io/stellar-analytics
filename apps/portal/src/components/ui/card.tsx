import type { HTMLAttributes } from 'react'
import { cn } from '#/lib/cn'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Adds the hover lift used on clickable cards. */
  lift?: boolean
}

export function Card({ lift, className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-lg border border-hairline bg-card p-6',
        lift &&
          'transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-hover',
        className,
      )}
      {...rest}
    />
  )
}
