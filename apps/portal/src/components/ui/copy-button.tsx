import { useEffect, useRef, useState } from 'react'
import { copyToClipboard } from '#/lib/clipboard'
import { IconButton } from './button'

/** Icon button that copies `text` and shows a check for two seconds. */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <>
      <IconButton
        key={copied ? 'done' : 'idle'}
        className={copied ? '[&_svg]:animate-pop' : ''}
        icon={copied ? 'check' : 'copy'}
        label={copied ? 'Copied' : label}
        onClick={() => {
          void copyToClipboard(text).then((ok) => {
            if (!ok) return
            setCopied(true)
            clearTimeout(timer.current)
            timer.current = setTimeout(() => setCopied(false), 2000)
          })
        }}
      />
      <span role="status" className="sr-only-clip">
        {copied ? 'Copied to clipboard' : ''}
      </span>
    </>
  )
}
