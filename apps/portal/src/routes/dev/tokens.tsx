import { createFileRoute, notFound } from '@tanstack/react-router'

export const Route = createFileRoute('/dev/tokens')({
  // Development aid only. Compare against design/canvas/Tokens.dc.html.
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: TokensPage,
})

const swatches: Array<{ group: string; items: Array<[string, string]> }> = [
  {
    group: 'Surfaces',
    items: [
      ['sky', 'bg-sky'],
      ['panel', 'bg-panel'],
      ['card', 'bg-card'],
      ['hairline', 'bg-hairline'],
      ['input-border', 'bg-input-border'],
    ],
  },
  {
    group: 'Text and actions',
    items: [
      ['ink', 'bg-ink'],
      ['brown', 'bg-brown'],
      ['primary', 'bg-primary'],
      ['primary-hover', 'bg-primary-hover'],
      ['peach', 'bg-peach'],
      ['muted', 'bg-muted'],
      ['muted-strong', 'bg-muted-strong'],
      ['focus', 'bg-focus'],
    ],
  },
  {
    group: 'Data',
    items: [
      ['data-card', 'bg-data-card'],
      ['data-border', 'bg-data-border'],
      ['data-accent', 'bg-data-accent'],
      ['data-bar', 'bg-data-bar'],
      ['data-track', 'bg-data-track'],
      ['gray-soft', 'bg-gray-soft'],
      ['banner', 'bg-banner'],
      ['code-bg', 'bg-code-bg'],
      ['chart', 'bg-chart'],
      ['chart-2', 'bg-chart-2'],
    ],
  },
  {
    group: 'Status',
    items: [
      ['ok-dot', 'bg-ok-dot'],
      ['ok-bg', 'bg-ok-bg'],
      ['warn-bg', 'bg-warn-bg'],
      ['danger', 'bg-danger'],
    ],
  },
]

const radii: Array<[string, string]> = [
  ['rounded-xs', 'rounded-xs'],
  ['rounded-sm', 'rounded-sm'],
  ['rounded-md', 'rounded-md'],
  ['rounded-lg', 'rounded-lg'],
  ['rounded-xl', 'rounded-xl'],
]

function TokensPage() {
  return (
    <main className="min-h-screen bg-sky p-6">
      <div className="mx-auto flex max-w-[1392px] flex-col gap-12 rounded-xl bg-panel px-14 py-12">
        <header className="flex flex-col gap-3">
          <span className="eyebrow">Design tokens (dev only)</span>
          <h1 className="text-h1 text-[44px]">
            Warm brown on soft grey.{' '}
            <span className="emph">Orange for actions and data.</span>
          </h1>
        </header>

        {swatches.map((g) => (
          <section key={g.group} className="flex flex-col gap-3">
            <div className="eyebrow">{g.group}</div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-4">
              {g.items.map(([name, cls]) => (
                <div key={name} className="flex flex-col gap-2">
                  <div
                    className={`${cls} h-16 rounded-md border border-brown/10`}
                  />
                  <code className="font-mono text-xs">{name}</code>
                </div>
              ))}
            </div>
          </section>
        ))}

        <section className="flex flex-col gap-4 rounded-lg border border-hairline bg-card p-6">
          <span className="eyebrow">Type</span>
          <p className="text-h1">H1 Good afternoon.</p>
          <p className="text-h2">
            H2 Add your site.{' '}
            <span className="emph">See your first visitor.</span>
          </p>
          <p>Body 16 / 400. No cookies, no IP addresses, no consent banner.</p>
          <p className="text-metric text-data-value">
            48,210{' '}
            <span className="text-sm font-normal text-muted-strong">
              page views
            </span>
          </p>
          <p className="font-mono text-[13px]">
            /account/&#123;account&#125; · st_7Kq2Xm
          </p>
          <p className="font-display-hero text-[34px] text-brown">
            Analytics without the creepy part
          </p>
        </section>

        <section className="flex flex-wrap gap-4">
          {radii.map(([name, cls]) => (
            <div key={name} className="flex flex-col gap-2">
              <div
                className={`${cls} size-16 border border-data-border bg-data-card`}
              />
              <code className="font-mono text-xs">{name}</code>
            </div>
          ))}
          <div className="grid h-16 w-32 place-items-center rounded-lg bg-card text-xs shadow-hover">
            shadow-hover
          </div>
          <div className="grid h-16 w-32 place-items-center rounded-md bg-card text-xs shadow-menu">
            shadow-menu
          </div>
        </section>
      </div>
    </main>
  )
}
