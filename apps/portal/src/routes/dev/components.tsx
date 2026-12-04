import { createFileRoute, notFound } from '@tanstack/react-router'
import { useState } from 'react'
import { Icon } from '#/components/icons'
import { TooltipProvider } from '#/components/ui/tooltip'
import { Banner } from '#/components/ui/banner'
import { Button, IconButton } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
import { ChecklistRow } from '#/components/ui/checklist'
import {
  CodeAttr,
  CodeBlock,
  CodeString,
  CodeTag,
} from '#/components/ui/code-block'
import { DateRangePicker } from '#/components/ui/date-range-picker'
import { DropdownSelect } from '#/components/ui/dropdown'
import {
  Checkbox,
  Field,
  Input,
  PrefixInput,
  Radio,
  Select,
} from '#/components/ui/field'
import { MetricTile } from '#/components/ui/metric-tile'
import { Pill, PulseDot } from '#/components/ui/pill'
import { RankedCard } from '#/components/ui/ranked-card'
import { Segmented } from '#/components/ui/segmented'
import { EmptyState, ErrorState, Skeleton } from '#/components/ui/states'
import { SortTh, Table, TBody, THead, Td, Th, Tr } from '#/components/ui/table'
import type { DateRangeValue } from '#/lib/date-range'
import { resolvePreset } from '#/lib/date-range'

export const Route = createFileRoute('/dev/components')({
  // Development aid only: every shared component in one place.
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: ComponentsPage,
})

const TODAY = '2026-12-04'

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-[22px] font-medium tracking-[-0.4px]">{title}</h2>
      {children}
    </section>
  )
}

function ComponentsPage() {
  const [range, setRange] = useState<DateRangeValue>(resolvePreset('7d', TODAY))
  const [trust, setTrust] = useState<'verified' | 'all'>('verified')
  const [sel, setSel] = useState('7d')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')

  return (
    <TooltipProvider>
      <main className="min-h-screen bg-sky p-6">
        <div className="mx-auto flex max-w-[1392px] flex-col gap-12 rounded-xl bg-panel px-14 py-12">
          <header>
            <span className="eyebrow">Components (dev only)</span>
            <h1 className="text-h1 text-[44px]">
              Small parts, <span className="emph">used everywhere.</span>
            </h1>
          </header>

          <Section title="Buttons and pills">
            <div className="flex flex-wrap items-center gap-3">
              <Button icon="plus">Add site</Button>
              <Button variant="secondary">Copy</Button>
              <Button variant="danger" icon="trash">
                Erase data
              </Button>
              <Button disabled>Disabled</Button>
              <Button size="sm">Add site</Button>
              <Button size="sm" variant="secondary">
                Verify
              </Button>
              <IconButton icon="download" label="Export as CSV" />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Pill variant="ok" dot>
                Verified
              </Pill>
              <Pill variant="warn" dot>
                Pending DNS
              </Pill>
              <Pill variant="warn">Suspect</Pill>
              <Pill variant="dark">Owner</Pill>
              <Pill>Member</Pill>
              <Pill variant="sky">normalized</Pill>
              <PulseDot />
            </div>
          </Section>

          <Section title="Fields and controls">
            <div className="grid max-w-[900px] grid-cols-2 gap-4">
              <Field label="Text field" help="Help text">
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    placeholder="you@project.org"
                  />
                )}
              </Field>
              <Field label="With prefix">
                {({ id }) => (
                  <PrefixInput
                    id={id}
                    prefix="https://"
                    placeholder="example.org"
                  />
                )}
              </Field>
              <Field label="Select">
                {({ id }) => (
                  <Select id={id}>
                    <option>Member</option>
                    <option>Owner</option>
                  </Select>
                )}
              </Field>
              <Field label="With error" error="Enter a valid domain">
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    aria-invalid
                    defaultValue="nope"
                  />
                )}
              </Field>
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <Segmented
                label="Traffic"
                value={trust}
                onChange={setTrust}
                options={[
                  { value: 'verified', label: 'Verified only' },
                  { value: 'all', label: 'Include suspect' },
                ]}
              />
              <Checkbox label="Checkbox" defaultChecked />
              <Radio label="Radio" name="r" defaultChecked />
              <DropdownSelect
                label="Example"
                icon="calendar"
                value={sel}
                onChange={setSel}
                options={[
                  { value: '7d', label: 'Last 7 days' },
                  { value: '30d', label: 'Last 30 days' },
                ]}
              />
              <DateRangePicker
                value={range}
                onChange={setRange}
                today={TODAY}
              />
            </div>
          </Section>

          <Section title="Metric tiles">
            <div className="grid grid-cols-3 gap-4">
              <MetricTile
                label="Page views"
                tip="Every page load that reaches the tracker."
                value={48210}
                delta={{ amount: 12.4, unit: '%' }}
                sub="vs previous 7 days"
                points={[14, 18, 16, 22, 21, 27, 25, 31, 29, 36, 34, 41]}
              />
              <MetricTile
                label="Bounce rate"
                tip="Share of visits that viewed a single page."
                value={41.3}
                format="percent"
                delta={{ amount: -2.3, unit: 'pts' }}
                sub="vs previous 7 days"
                points={[40, 43, 42, 45, 41, 40, 39]}
              />
              <MetricTile
                label="Avg. session duration"
                tip="Average time within a visit."
                value={187}
                format="duration"
                delta={{ amount: 6.2, unit: '%' }}
                sub="vs previous 7 days"
                points={[10, 12, 11, 14, 13, 15]}
              />
            </div>
          </Section>

          <Section title="Ranked cards and table">
            <div className="grid grid-cols-2 gap-4">
              <RankedCard
                title="Top pages"
                tip="Pages ranked by unique visitors."
                col1="Page"
                col2="Visitors"
                mono
                rows={[
                  { label: '/', value: '6,214', pct: 100 },
                  { label: '/swap', value: '4,882', pct: 79 },
                  {
                    label: '/account/{account}',
                    value: '1,874',
                    pct: 30,
                    badge: 'normalized',
                  },
                ]}
              />
              <Card>
                <Table label="Example table">
                  <THead>
                    <Tr>
                      <Th>Event</Th>
                      <SortTh
                        active
                        direction={dir}
                        onSort={() => setDir(dir === 'asc' ? 'desc' : 'asc')}
                        align="right"
                      >
                        Count
                      </SortTh>
                    </Tr>
                  </THead>
                  <TBody>
                    <Tr>
                      <Td>wallet_connect_click</Td>
                      <Td className="num text-right">2,310</Td>
                    </Tr>
                    <Tr>
                      <Td>swap_completed</Td>
                      <Td className="num text-right">884</Td>
                    </Tr>
                  </TBody>
                </Table>
              </Card>
            </div>
          </Section>

          <Section title="Checklist, banner, code, states">
            <Card>
              <ul className="m-0 list-none p-0">
                <ChecklistRow
                  title="Create your account"
                  description="Done."
                  done
                />
                <ChecklistRow
                  title="Add your site"
                  description="Enter the domain you want to measure."
                  done={false}
                  action={<Button size="sm">Add site</Button>}
                  last
                />
              </ul>
            </Card>
            <Banner
              eyebrow="Quick start"
              lead="Ship your first tracker"
              emphasis="in 2 minutes."
              body="Add your site, paste one script tag, verify with a DNS record."
              action={<Button icon="arrowRight">Add your site</Button>}
            />
            <CodeBlock
              label="Script tag"
              copyText="<script defer src=...></script>"
            >
              <CodeTag>&lt;script</CodeTag> <CodeAttr>defer</CodeAttr>{' '}
              <CodeAttr>src</CodeAttr>=
              <CodeString>"https://…/v/1.0.0/sc.js"</CodeString>
              <CodeTag>&gt;&lt;/script&gt;</CodeTag>
            </CodeBlock>
            <div className="grid grid-cols-2 gap-4">
              <ErrorState onRetry={() => undefined} />
              <div className="flex flex-col gap-2">
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-24" />
              </div>
            </div>
            <EmptyState
              eyebrow="Listening"
              title="Waiting for your first event"
              body="Open your site in a new tab."
            >
              <Icon name="globe" />
            </EmptyState>
          </Section>
        </div>
      </main>
    </TooltipProvider>
  )
}
