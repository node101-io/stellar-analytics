// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button, IconButton } from './button'
import { ChecklistRow } from './checklist'
import { CodeBlock } from './code-block'
import { DateRangePicker } from './date-range-picker'
import { Field, Input } from './field'
import { MetricTile } from './metric-tile'
import { Pill } from './pill'
import { RankedCard, barWidth } from './ranked-card'
import { Segmented } from './segmented'
import { ErrorState } from './states'
import { SortTh, Table, THead, Tr } from './table'
import { InfoTip, TooltipProvider } from './tooltip'

describe('Segmented', () => {
  it('exposes aria-pressed and reports changes', async () => {
    const onChange = vi.fn()
    render(
      <Segmented
        label="Traffic"
        value="verified"
        onChange={onChange}
        options={[
          { value: 'verified', label: 'Verified only' },
          { value: 'all', label: 'Include suspect' },
        ]}
      />,
    )
    expect(screen.getByRole('group', { name: 'Traffic' })).toBeTruthy()
    expect(
      screen
        .getByRole('button', { name: 'Verified only' })
        .getAttribute('aria-pressed'),
    ).toBe('true')
    await userEvent.click(
      screen.getByRole('button', { name: 'Include suspect' }),
    )
    expect(onChange).toHaveBeenCalledWith('all')
  })
})

describe('InfoTip', () => {
  it('uses the tip text as its accessible name and shows it on keyboard focus', async () => {
    render(
      <TooltipProvider>
        <InfoTip text="Distinct visitors, no cookies." />
      </TooltipProvider>,
    )
    const btn = screen.getByRole('button', {
      name: 'Distinct visitors, no cookies.',
    })
    await userEvent.tab()
    expect(document.activeElement).toBe(btn)
    expect(
      (await screen.findAllByText('Distinct visitors, no cookies.')).length,
    ).toBeGreaterThan(0)
  })
})

describe('CodeBlock', () => {
  it('copies the plain text and confirms', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    render(
      <CodeBlock label="Script tag" copyText="<script></script>">
        code
      </CodeBlock>,
    )
    await userEvent.click(screen.getByRole('button', { name: /copy/i }))
    expect(writeText).toHaveBeenCalledWith('<script></script>')
    expect(await screen.findByText('Copied')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Script tag' }).tabIndex).toBe(0)
  })
})

describe('MetricTile', () => {
  it('has the exact value for screen readers and labels the delta direction', () => {
    render(
      <TooltipProvider>
        <MetricTile
          label="Page views"
          tip="tip"
          value={48210}
          delta={{ amount: 12.4, unit: '%' }}
          sub="vs previous 7 days"
          points={[1, 2, 3]}
        />
      </TooltipProvider>,
    )
    expect(screen.getAllByText('48,210').length).toBeGreaterThan(0)
    expect(screen.getByText('increase')).toBeTruthy()
    expect(screen.getByText('vs previous 7 days')).toBeTruthy()
  })
})

describe('RankedCard', () => {
  const rows = [
    { label: '/swap', value: '10', pct: 100 },
    { label: '/pools', value: '5', pct: 50 },
  ]
  it('filters rows with the search toggle', async () => {
    render(
      <TooltipProvider>
        <RankedCard
          title="Top pages"
          tip="tip"
          col1="Page"
          col2="Visitors"
          rows={rows}
          mono
        />
      </TooltipProvider>,
    )
    expect(screen.getByText('/pools')).toBeTruthy()
    await userEvent.click(
      screen.getByRole('button', { name: 'Search Top pages' }),
    )
    await userEvent.type(screen.getByRole('searchbox'), 'swap')
    expect(screen.queryByText('/pools')).toBeNull()
    expect(screen.getByText('/swap')).toBeTruthy()
  })
  it('gives equal values equal bars, whatever the label length', () => {
    const tied = [
      { label: 'Nigeria', value: '22', pct: 22 },
      { label: 'Singapore', value: '22', pct: 22 },
      { label: 'United States', value: '100', pct: 100 },
    ]
    expect(barWidth(22, tied).width).toBe(barWidth(22, tied).width)
    render(
      <TooltipProvider>
        <RankedCard
          title="Countries"
          tip="tip"
          col1="Country"
          col2="Visitors"
          rows={tied}
        />
      </TooltipProvider>,
    )
    const bar = (label: string) =>
      screen.getByText(label).parentElement?.style.width
    expect(bar('Nigeria')).toBeTruthy()
    expect(bar('Nigeria')).toBe(bar('Singapore'))
    expect(bar('Nigeria')).not.toBe(bar('United States'))
  })
  it('shows an empty message', () => {
    render(
      <TooltipProvider>
        <RankedCard
          title="Referrers"
          tip="tip"
          col1="Source"
          col2="Visitors"
          rows={[]}
        />
      </TooltipProvider>,
    )
    expect(screen.getByText('No data in this range.')).toBeTruthy()
  })
})

describe('barWidth', () => {
  const row = (label: string, extra = {}) => ({
    label,
    value: '1',
    pct: 50,
    ...extra,
  })

  it('uses one floor per card, sized by the longest label', () => {
    const short = barWidth(0, [row('a'), row('bb')])
    const long = barWidth(0, [row('a'), row('a-much-longer-label')])
    expect(short.floor).toContain('2ch')
    expect(long.floor).toContain('19ch')
    expect(barWidth(10, [row('a'), row('bb')]).floor).toBe(short.floor)
  })

  it('makes room for a flag, leaves a badge outside the bar, and caps the floor', () => {
    expect(barWidth(0, [row('x')]).floor).toContain('24px')
    expect(barWidth(0, [row('x', { flag: 'red' })]).floor).toContain('54px')
    expect(barWidth(0, [row('x', { badge: 'normalized' })]).floor).toBe(
      barWidth(0, [row('x')]).floor,
    )
    expect(barWidth(0, [row('x')]).floor).toContain('55%')
  })

  it('goes from the floor (0) to the full row (100) and clamps', () => {
    const rows = [row('x')]
    expect(barWidth(0, rows).width).toContain('* 0)')
    expect(barWidth(100, rows).width).toContain('* 1)')
    expect(barWidth(250, rows).width).toBe(barWidth(100, rows).width)
    expect(barWidth(-5, rows).width).toBe(barWidth(0, rows).width)
  })
})

describe('Table', () => {
  it('is a labelled, focusable region and sort headers set aria-sort', async () => {
    const onSort = vi.fn()
    render(
      <Table label="Events">
        <THead>
          <Tr>
            <SortTh active direction="desc" onSort={onSort}>
              Count
            </SortTh>
          </Tr>
        </THead>
      </Table>,
    )
    expect(screen.getByRole('region', { name: 'Events' }).tabIndex).toBe(0)
    expect(
      screen
        .getByRole('columnheader', { name: 'Count' })
        .getAttribute('aria-sort'),
    ).toBe('descending')
    await userEvent.click(screen.getByRole('button', { name: 'Count' }))
    expect(onSort).toHaveBeenCalled()
  })
})

describe('DateRangePicker', () => {
  it('shows date inputs for a custom range and reports edits', () => {
    const onChange = vi.fn()
    render(
      <DateRangePicker
        today="2026-12-04"
        value={{ preset: 'custom', from: '2026-12-01', to: '2026-12-03' }}
        onChange={onChange}
      />,
    )
    const from = screen.getByLabelText('From')
    fireEvent.change(from, { target: { value: '2026-11-30' } })
    expect(onChange).toHaveBeenCalledWith({
      preset: 'custom',
      from: '2026-11-30',
      to: '2026-12-03',
    })
  })
  it('names the current preset on the trigger', () => {
    render(
      <DateRangePicker
        today="2026-12-04"
        value={{ preset: '7d', from: '2026-11-28', to: '2026-12-04' }}
        onChange={() => undefined}
      />,
    )
    expect(
      screen.getByRole('button', { name: 'Date range: Last 7 days' }),
    ).toBeTruthy()
  })
})

describe('Field', () => {
  it('links label, control and error text', () => {
    render(
      <Field label="Domain" error="Enter a valid domain">
        {({ id, describedBy }) => (
          <Input id={id} aria-describedby={describedBy} />
        )}
      </Field>,
    )
    const input = screen.getByLabelText('Domain')
    const described = input.getAttribute('aria-describedby')
    expect(described).toBeTruthy()
    expect(document.getElementById(described ?? '')?.textContent).toBe(
      'Enter a valid domain',
    )
  })
})

describe('misc', () => {
  it('ChecklistRow marks done state in text, not colour alone', () => {
    render(<ChecklistRow title="Add your site" description="d" done />)
    expect(screen.getByText('(done)', { exact: false })).toBeTruthy()
    expect(screen.getByText('Done')).toBeTruthy()
  })
  it('ErrorState is an alert with a working retry', async () => {
    const onRetry = vi.fn()
    render(<ErrorState onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalled()
  })
  it('IconButton requires and exposes a label; Button defaults to type=button', () => {
    render(
      <>
        <IconButton icon="download" label="Export as CSV" />
        <Button>Go</Button>
        <Pill variant="ok" dot>
          Verified
        </Pill>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Export as CSV' })).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Go' }).getAttribute('type'),
    ).toBe('button')
  })
})

describe('Button loading', () => {
  it('shows a spinner, disables itself and announces busy', () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        Saving
      </Button>,
    )
    const btn = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Saving',
    })
    expect(btn.disabled).toBe(true)
    expect(btn.getAttribute('aria-busy')).toBe('true')
    expect(btn.querySelector('svg')).not.toBeNull()
    fireEvent.click(btn)
    expect(onClick).not.toHaveBeenCalled()
  })
  it('is not busy by default', () => {
    render(<Button>Go</Button>)
    expect(
      screen.getByRole('button', { name: 'Go' }).getAttribute('aria-busy'),
    ).toBeNull()
  })
})
