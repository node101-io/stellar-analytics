// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button, IconButton } from './button'
import { ChecklistRow } from './checklist'
import { CodeBlock } from './code-block'
import { DateRangePicker } from './date-range-picker'
import { Field, Input } from './field'
import { MetricTile } from './metric-tile'
import { Pill } from './pill'
import { RankedCard, layoutLabel, placeLabel } from './ranked-card'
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
    const { container } = render(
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
    const widths = [
      ...container.querySelectorAll<HTMLElement>('span.bg-data-bar'),
    ].map((el) => el.style.width)
    expect(widths).toEqual(['max(22%, 8px)', 'max(22%, 8px)', 'max(100%, 8px)'])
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

describe('placeLabel', () => {
  it('keeps a label that fits inside its bar', () => {
    expect(placeLabel({ rowWidth: 400, barWidth: 200, labelWidth: 150 })).toBe(
      'inside',
    )
    // exactly the room left after 12px padding on each side
    expect(placeLabel({ rowWidth: 400, barWidth: 200, labelWidth: 176 })).toBe(
      'inside',
    )
  })

  it('writes a label beside a bar it would spill out of', () => {
    expect(placeLabel({ rowWidth: 400, barWidth: 60, labelWidth: 150 })).toBe(
      'outside',
    )
    expect(placeLabel({ rowWidth: 400, barWidth: 8, labelWidth: 120 })).toBe(
      'outside',
    )
  })

  it('picks the roomier side when neither fits, so the label is cut least', () => {
    // inside has 278, beside the bar only 90: stay inside (cut)
    expect(placeLabel({ rowWidth: 400, barWidth: 302, labelWidth: 300 })).toBe(
      'inside',
    )
    expect(placeLabel({ rowWidth: 400, barWidth: 64, labelWidth: 380 })).toBe(
      'outside',
    )
    // a nearly full bar has no room beside it
    expect(placeLabel({ rowWidth: 400, barWidth: 390, labelWidth: 500 })).toBe(
      'inside',
    )
  })
})

describe('layoutLabel', () => {
  const base = { rowWidth: 400, labelWidth: 150, badgeWidth: 0 }

  it('keeps the badge when label and badge fit together', () => {
    expect(layoutLabel({ ...base, barWidth: 360, badgeWidth: 90 })).toEqual({
      place: 'inside',
      showBadge: true,
    })
    expect(layoutLabel({ ...base, barWidth: 40, badgeWidth: 90 })).toEqual({
      place: 'outside',
      showBadge: true,
    })
  })

  it('hides the badge, not the path, when both do not fit', () => {
    // beside the bar there is 400 - 130 - 8 = 262, label + badge needs 250 + 10
    const r = layoutLabel({
      ...base,
      barWidth: 130,
      labelWidth: 160,
      badgeWidth: 100,
    })
    expect(r.place).toBe('outside')
    expect(r.showBadge).toBe(false)
  })

  it('has no badge to show for rows without one', () => {
    expect(layoutLabel({ ...base, barWidth: 360 }).showBadge).toBe(false)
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
  it('shows From and To buttons for a custom range and reports a picked range', async () => {
    const onChange = vi.fn()
    render(
      <DateRangePicker
        today="2026-12-04"
        value={{ preset: 'custom', from: '2026-12-01', to: '2026-12-03' }}
        onChange={onChange}
      />,
    )
    expect(
      screen.getByRole('button', { name: 'From: 1 Dec 2026' }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'To: 3 Dec 2026' })).toBeTruthy()
    await userEvent.click(
      screen.getByRole('button', { name: 'From: 1 Dec 2026' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Choose a date range',
    })
    await userEvent.click(
      within(dialog).getByRole('button', { name: '2 Dec 2026' }),
    )
    await userEvent.click(
      within(dialog).getByRole('button', { name: '4 Dec 2026' }),
    )
    expect(onChange).toHaveBeenLastCalledWith({
      preset: 'custom',
      from: '2026-12-02',
      to: '2026-12-04',
    })
  })
  it('shows no calendar buttons for a preset range', () => {
    render(
      <DateRangePicker
        today="2026-12-04"
        value={{ preset: '30d', from: '2026-11-05', to: '2026-12-04' }}
        onChange={() => undefined}
      />,
    )
    expect(screen.queryByRole('button', { name: /^From:/ })).toBeNull()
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
