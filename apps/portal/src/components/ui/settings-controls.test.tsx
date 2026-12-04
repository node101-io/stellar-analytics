// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DateRangeCalendar } from './date-range-calendar'
import { RichSelect } from './rich-select'

const TODAY = '2026-12-04'

describe('DateRangeCalendar', () => {
  function setup(onChange = vi.fn()) {
    render(
      <DateRangeCalendar
        from="2026-11-01"
        to="2026-11-30"
        today={TODAY}
        onChange={onChange}
      />,
    )
    return onChange
  }

  it('shows the committed range on its two buttons', () => {
    setup()
    expect(
      screen.getByRole('button', { name: 'From: 1 Nov 2026' }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'To: 30 Nov 2026' })).toBeTruthy()
  })

  it('opens a calendar on the month of the range and picks a new range with two clicks', async () => {
    const onChange = setup()
    await userEvent.click(
      screen.getByRole('button', { name: 'From: 1 Nov 2026' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Choose a date range',
    })
    expect(within(dialog).getByText('November 2026')).toBeTruthy()
    await userEvent.click(
      within(dialog).getByRole('button', { name: '10 Nov 2026' }),
    )
    expect(within(dialog).getByText('Now pick an end date')).toBeTruthy()
    await userEvent.click(
      within(dialog).getByRole('button', { name: '20 Nov 2026' }),
    )
    expect(onChange).toHaveBeenLastCalledWith({
      from: '2026-11-10',
      to: '2026-11-20',
    })
    expect(within(dialog).getByText('11 days selected')).toBeTruthy()
  })

  it('editing the end with an earlier day swaps the two ends', async () => {
    const onChange = vi.fn()
    render(
      <DateRangeCalendar
        from="2026-11-10"
        to="2026-11-20"
        today={TODAY}
        onChange={onChange}
      />,
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'To: 20 Nov 2026' }),
    )
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: '5 Nov 2026' }),
    )
    expect(onChange).toHaveBeenLastCalledWith({
      from: '2026-11-05',
      to: '2026-11-10',
    })
  })

  it('quick ranges apply immediately', async () => {
    const onChange = setup()
    await userEvent.click(
      screen.getByRole('button', { name: 'From: 1 Nov 2026' }),
    )
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Last 7 days' }),
    )
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-11-28', to: TODAY })
  })

  it('cannot pick days after today and cannot go to future months', async () => {
    setup()
    await userEvent.click(
      screen.getByRole('button', { name: 'To: 30 Nov 2026' }),
    )
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Next month' }),
    )
    expect(within(dialog).getByText('December 2026')).toBeTruthy()
    const btn = (name: string) =>
      within(dialog).getByRole<HTMLButtonElement>('button', { name })
    expect(btn('5 Dec 2026').disabled).toBe(true)
    expect(btn('4 Dec 2026').disabled).toBe(false)
    expect(btn('Next month').disabled).toBe(true)
  })

  it('has exactly one day in the tab order (roving tabindex) and closes with Done', async () => {
    setup()
    await userEvent.click(
      screen.getByRole('button', { name: 'From: 1 Nov 2026' }),
    )
    const dialog = await screen.findByRole('dialog')
    const tabbable = within(dialog)
      .getAllByRole('button')
      .filter((b) => b.dataset.iso && b.tabIndex === 0)
    expect(tabbable).toHaveLength(1)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a single click then Done commits a one-day range', async () => {
    const onChange = setup()
    await userEvent.click(
      screen.getByRole('button', { name: 'From: 1 Nov 2026' }),
    )
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: '12 Nov 2026' }),
    )
    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(onChange).toHaveBeenLastCalledWith({
      from: '2026-11-12',
      to: '2026-11-12',
    })
  })
})

describe('RichSelect', () => {
  function Harness({ onPick }: { onPick: (v: string) => void }) {
    const [v, setV] = useState('a')
    return (
      <RichSelect
        label="Role"
        value={v}
        header="Choose"
        onChange={(x) => {
          setV(x)
          onPick(x)
        }}
        trigger={<span>{v === 'a' ? 'Member' : 'Owner'}</span>}
        options={[
          { value: 'a', content: <span>Member</span> },
          { value: 'b', content: <span>Owner</span> },
        ]}
      />
    )
  }

  it('names the button with label and value, opens from the keyboard and picks an option', async () => {
    const onPick = vi.fn()
    render(<Harness onPick={onPick} />)
    const btn = screen.getByRole('button', { name: 'Role Member' })
    btn.focus()
    await userEvent.keyboard('{Enter}')
    const menu = await screen.findByRole('menu')
    expect(within(menu).getByText('Choose')).toBeTruthy()
    const owner = within(menu).getByRole('menuitemradio', { name: 'Owner' })
    expect(
      within(menu)
        .getByRole('menuitemradio', { name: 'Member' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    await userEvent.click(owner)
    expect(onPick).toHaveBeenCalledWith('b')
    expect(
      await screen.findByRole('button', { name: 'Role Owner' }),
    ).toBeTruthy()
  })

  it('is named from its visible content, so the status pill is part of the name (label-in-name)', () => {
    render(
      <RichSelect
        label="Site"
        value="x"
        onChange={() => undefined}
        trigger={
          <>
            <span>aquila.finance</span>
            <span>Verified</span>
          </>
        }
        options={[{ value: 'x', content: <span>aquila.finance</span> }]}
      />,
    )
    expect(
      screen.getByRole('button', {
        name: /^Site\s*aquila\.finance\s*Verified$/,
      }),
    ).toBeTruthy()
  })
})
