import { Fragment } from 'react'

/** Render `/account/{account}` with the {placeholders} in the data accent colour. */
export function PlaceholderText({ text }: { text: string }) {
  const parts = text.split(/(\{[a-z_]+\})/).filter(Boolean)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('{') ? (
          <span key={i} className="font-medium text-data-accent">
            {p}
          </span>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}
