import { DOCS_URL } from '#/config'
import { buttonClasses } from '../ui/button'
import { Icon } from '../icons'
import { Tooltip } from '../ui/tooltip'

/** Docs entry. Until the docs exist (phase 2) it shows as disabled instead of linking nowhere. */
export function DocsLink({
  label = 'Docs',
  variant = 'secondary',
}: {
  label?: string
  variant?: 'secondary' | 'primary'
}) {
  const classes = buttonClasses({ variant })
  if (DOCS_URL) {
    return (
      <a href={DOCS_URL} className={classes} target="_blank" rel="noreferrer">
        <Icon name="doc" size={18} />
        {label}
      </a>
    )
  }
  return (
    <Tooltip content="The docs are written in phase 2, together with the real tracker.">
      <button
        type="button"
        aria-disabled="true"
        onClick={(e) => e.preventDefault()}
        className={`${classes} cursor-not-allowed opacity-55`}
      >
        <Icon name="doc" size={18} />
        {label}
      </button>
    </Tooltip>
  )
}
