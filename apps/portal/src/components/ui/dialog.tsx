import * as Dialog from '@radix-ui/react-dialog'
import type { ReactNode } from 'react'
import { useId, useState } from 'react'
import { Button } from './button'
import { Field, Input } from './field'

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: ReactNode
  /** When set, the user must type this exact text before the action enables. */
  confirmText?: string
  actionLabel: string
  danger?: boolean
  onConfirm: () => void
}

/**
 * Confirmation modal with focus trap, Escape to close and focus return (Radix).
 * For destructive actions it asks the user to type the name of what they delete.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText,
  actionLabel,
  danger = true,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState('')
  const descId = useId()
  const ready = confirmText === undefined || typed.trim() === confirmText

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        if (!o) setTyped('')
        onOpenChange(o)
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-brown/40 data-[state=closed]:animate-overlay-out data-[state=open]:animate-overlay-in" />
        <Dialog.Content
          aria-describedby={descId}
          className="fixed top-1/2 left-1/2 z-50 flex w-[min(480px,calc(100vw-24px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 rounded-xl bg-white p-7 shadow-[0_20px_50px_rgba(43,20,8,0.25)] data-[state=closed]:animate-dialog-out data-[state=open]:animate-dialog-in"
        >
          <div className="flex flex-col gap-2">
            <Dialog.Title className="text-xl font-semibold tracking-[-0.3px]">
              {title}
            </Dialog.Title>
            <Dialog.Description
              id={descId}
              className="text-[15px] text-muted-strong"
            >
              {description}
            </Dialog.Description>
          </div>
          {confirmText !== undefined ? (
            <Field
              label={
                <>
                  Type <span className="font-mono">{confirmText}</span> to
                  confirm
                </>
              }
            >
              {({ id }) => (
                <Input
                  id={id}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                />
              )}
            </Field>
          ) : null}
          <div className="flex justify-end gap-2.5">
            <Dialog.Close asChild>
              <Button variant="secondary">Cancel</Button>
            </Dialog.Close>
            <Button
              variant={danger ? 'danger' : 'primary'}
              disabled={!ready}
              onClick={() => {
                onConfirm()
                setTyped('')
                onOpenChange(false)
              }}
            >
              {actionLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
