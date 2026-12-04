import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { Fragment } from 'react'

export interface Crumb {
  label: string
  to?: '/' | '/sites'
}

interface PageHeaderProps {
  crumbs?: Crumb[]
  title: string
  /** Italic emphasised tail of the title, e.g. "See your first visitor." */
  emphasis?: string
  description?: ReactNode
  /** Right-aligned actions (buttons, pickers). */
  actions?: ReactNode
}

export function PageHeader({
  crumbs,
  title,
  emphasis,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {crumbs?.length ? (
          <nav
            aria-label="Breadcrumb"
            className="mb-2.5 flex items-center gap-2 text-[13px] text-muted-strong"
          >
            {crumbs.map((c, i) => (
              <Fragment key={c.label}>
                {i > 0 ? <span aria-hidden>/</span> : null}
                {c.to ? (
                  <Link
                    to={c.to}
                    className="text-muted-strong no-underline hover:text-brown hover:underline"
                  >
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="font-medium text-ink">
                    {c.label}
                  </span>
                )}
              </Fragment>
            ))}
          </nav>
        ) : null}
        <h1 className="text-h1 max-[859px]:text-[28px]">
          {title}
          {emphasis ? (
            <>
              {' '}
              <span className="emph">{emphasis}</span>
            </>
          ) : null}
        </h1>
        {description ? (
          <div className="mt-2 text-[15px] text-muted-strong">
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-3">{actions}</div>
      ) : null}
    </div>
  )
}
