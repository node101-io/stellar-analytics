import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '#/lib/cn'
import { Icon } from '../icons'

/** Syntax spans, to be used inside <CodeBlock>. */
export const CodeTag = ({ children }: { children: ReactNode }) => (
  <span className="text-code-tag">{children}</span>
)
export const CodeAttr = ({ children }: { children: ReactNode }) => (
  <span className="text-code-attr">{children}</span>
)
export const CodeString = ({ children }: { children: ReactNode }) => (
  <span className="text-code-string">{children}</span>
)
export const CodeComment = ({ children }: { children: ReactNode }) => (
  <span className="text-code-comment">{children}</span>
)

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for non-secure contexts and older browsers.
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.append(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

interface CodeBlockProps {
  /** Plain text that the Copy button puts on the clipboard. */
  copyText: string
  /** Accessible name of the code region. */
  label: string
  children: ReactNode
  className?: string
}

export function CodeBlock({
  copyText,
  label,
  children,
  className,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  async function copy() {
    if (await copyToClipboard(copyText)) {
      setCopied(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className={cn('relative', className)}>
      <div
        tabIndex={0}
        role="region"
        aria-label={label}
        className="overflow-x-auto rounded-[14px] bg-brown px-[22px] py-5 pr-24 font-mono text-[12.5px] leading-[1.75] whitespace-pre text-code-text"
      >
        {children}
      </div>
      <button
        type="button"
        onClick={() => void copy()}
        className="absolute top-2.5 right-2.5 inline-flex h-[34px] cursor-pointer items-center gap-2 rounded-sm border border-white/30 bg-white/15 px-3.5 text-[13px] font-medium text-white hover:bg-white/25"
      >
        <Icon name={copied ? 'check' : 'copy'} size={16} />
        {copied ? 'Copied' : 'Copy'}
      </button>
      <span role="status" className="sr-only-clip">
        {copied ? 'Copied to clipboard' : ''}
      </span>
    </div>
  )
}
