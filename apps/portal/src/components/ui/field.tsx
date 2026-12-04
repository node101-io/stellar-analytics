import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from 'react'
import { useId } from 'react'
import { cn } from '#/lib/cn'
import { Icon } from '../icons'

const inputBase =
  'block h-11 w-full rounded-md border border-input-border bg-white px-3.5 text-[15px] placeholder:text-muted hover:border-muted-strong'

interface FieldProps {
  label: ReactNode
  help?: ReactNode
  error?: string
  /** Receives the generated id and describedby id to wire to the control. */
  children: (props: {
    id: string
    describedBy: string | undefined
  }) => ReactNode
  className?: string
}

/** Label above, control, optional help or error text below. */
export function Field({ label, help, error, children, className }: FieldProps) {
  const id = useId()
  const helpId = `${id}-help`
  const hasText = Boolean(help ?? error)
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">
        {label}
      </label>
      {children({ id, describedBy: hasText ? helpId : undefined })}
      {hasText ? (
        <p
          id={helpId}
          className={cn(
            'mt-1.5 text-[13px]',
            error ? 'text-danger' : 'text-muted-strong',
          )}
        >
          {error ?? help}
        </p>
      ) : null}
    </div>
  )
}

export function Input({
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputBase, className)} {...rest} />
}

/** Input with a fixed prefix such as "https://". */
export function PrefixInput({
  prefix,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { prefix: string }) {
  return (
    <div
      className={cn(
        'flex h-11 items-center rounded-md border border-input-border bg-white focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus hover:border-muted-strong',
        className,
      )}
    >
      <span aria-hidden className="pl-3.5 text-[15px] text-muted-strong">
        {prefix}
      </span>
      <input
        className="h-full min-w-0 flex-1 rounded-md border-0 bg-transparent px-1.5 text-[15px] outline-none placeholder:text-muted focus-visible:outline-none"
        {...rest}
      />
    </div>
  )
}

export function Select({
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cn(
          inputBase,
          'cursor-pointer appearance-none pr-10',
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted-strong"
      />
    </div>
  )
}

export function Checkbox({
  label,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-2.5 text-[15px]',
        className,
      )}
    >
      <input
        type="checkbox"
        className="size-5 cursor-pointer accent-brown"
        {...rest}
      />
      {label}
    </label>
  )
}

export function Radio({
  label,
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-2.5 text-[15px]',
        className,
      )}
    >
      <input
        type="radio"
        className="size-5 cursor-pointer accent-brown"
        {...rest}
      />
      {label}
    </label>
  )
}
