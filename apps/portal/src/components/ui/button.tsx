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
    'inline-flex items-center justify-center gap-2 border font-medium leading-none whitespace-nowrap no-underline transition-[background,border-color,transform,box-shadow,opacity] duration-150 ease-out select-none active:scale-[0.97] active:duration-75',
    size === 'md'
      ? 'h-[42px] rounded-md px-[18px] text-sm'
      : 'h-[34px] rounded-sm px-3.5 text-[13px]',
    variant === 'primary' &&
      'border-transparent bg-primary text-brown hover:-translate-y-px hover:bg-primary-hover hover:text-brown hover:shadow-[0_6px_16px_rgba(43,20,8,0.22)] active:translate-y-0 active:shadow-none',
    variant === 'secondary' &&
      'border-line bg-white text-ink hover:-translate-y-px hover:border-line-hover hover:bg-[#fdfbfa] hover:shadow-[0_4px_12px_rgba(43,20,8,0.08)] active:translate-y-0 active:shadow-none',
    variant === 'danger' &&
      'border-danger-border bg-white text-danger hover:-translate-y-px hover:bg-danger-hover active:translate-y-0',
    'disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:translate-y-0 disabled:hover:shadow-none disabled:active:scale-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-55',
    className,
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  /** Shows a spinner, disables the button and sets aria-busy. */
  loading?: boolean
  children?: ReactNode
}

/** Small rotating arc, uses the button's text colour. */
export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className="flex-none animate-spin-slow"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2.5"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Button({
  variant,
  size,
  icon,
  loading,
  disabled,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        buttonClasses({ variant, size }),
        'cursor-pointer',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Spinner size={size === 'sm' ? 14 : 16} />
      ) : icon ? (
        <Icon name={icon} size={size === 'sm' ? 16 : 18} />
      ) : null}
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
        'inline-flex size-[34px] cursor-pointer items-center justify-center rounded-sm border-0 bg-transparent p-0 text-muted-strong transition-[background,color,transform] duration-150 hover:bg-[#f1ece8] hover:text-brown active:scale-90 active:duration-75',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  )
}
