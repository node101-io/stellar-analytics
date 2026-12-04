import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '#/lib/cn'
import type { IconName } from '../icons'
import { Icon } from '../icons'

export type ButtonVariant = 'primary' | 'secondary' | 'danger'
export type ButtonSize = 'md' | 'sm'

/** Class string for anything that should look like a button (links included). */
export function buttonClasses({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant
  size?: ButtonSize
  className?: string
} = {}): string {
  return cn(
    'inline-flex items-center justify-center gap-2 border font-medium leading-none whitespace-nowrap no-underline transition-[background,border-color,transform,box-shadow] duration-150',
    size === 'md'
      ? 'h-[42px] rounded-md px-[18px] text-sm'
      : 'h-[34px] rounded-sm px-3.5 text-[13px]',
    variant === 'primary' &&
      'border-transparent bg-brown text-white hover:bg-brown-hover hover:text-white',
    variant === 'secondary' &&
      'border-line bg-white text-ink hover:border-line-hover hover:bg-[#fdfbfa]',
    variant === 'danger' &&
      'border-danger-border bg-white text-danger hover:bg-danger-hover',
    'disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:cursor-not-allowed aria-disabled:opacity-55',
    className,
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  children?: ReactNode
}

export function Button({
  variant,
  size,
  icon,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        buttonClasses({ variant, size }),
        'cursor-pointer',
        className,
      )}
      {...rest}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 18} /> : null}
      {children}
    </button>
  )
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconName
  /** Required: icon-only buttons need an accessible name. */
  label: string
  size?: number
}

export function IconButton({
  icon,
  label,
  size = 18,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        'inline-flex size-[34px] cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 text-muted-strong transition-colors duration-150 hover:bg-[#f1ece8] hover:text-brown',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  )
}
