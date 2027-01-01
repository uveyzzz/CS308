import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'SALES_MANAGER' }
const report = (from, to) => `GET /api/admin/sales/report?from=${from}&to=${to}`
const LAST_30_DAYS = report('2026-11-24', '2026-12-23')

const day = (date, revenue, refunds, cost, orders = 1) => ({
  date,
  revenue,
  refunds,
  cost,
  profit: revenue - refunds - cost,
  orders,
})

const DECEMBER = {
  from: '2026-12-01',
  to: '2026-12-04',
  totals: { revenue: 250, refunds: 100, cost: 70, profit: 80, orders: 2 },
  days: [
    day('2026-12-01', 200, 0, 80),
    day('2026-12-02', 0, 0, 0, 0),
    day('2026-12-03', 50, 0, 30),
    day('2026-12-04', 0, 100, -40, 0),
  ],
}

function openAsManager(path, routes) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], ...routes })
  renderApp(path)
  return fetchSpy
}

const totals = () => screen.getByRole('status').parentElement.querySelector('.report-totals')

describe('ReportPage (SCRUM-67)', () => {
  beforeEach(() => {
    // "Today" is 23 Dec 2026, so the default range is 24 Nov to 23 Dec.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 15, 0) })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens on the last 30 days with revenue, refunds, cost and profit', async () => {
    openAsManager('/admin/sales/report', { [LAST_30_DAYS]: [200, DECEMBER] })

    expect(await screen.findByRole('img', { name: 'Revenue and profit per day' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revenue' })).toHaveAttribute('aria-current', 'page')
    const figures = within(totals())
    expect(figures.getByText('$250.00')).toBeInTheDocument()
    expect(figures.getByText('$100.00')).toBeInTheDocument()
    expect(figures.getByText('$70.00')).toBeInTheDocument()
    expect(figures.getByText('$80.00')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('1 Dec 2026 – 4 Dec 2026: 2 orders.')
    expect(screen.getByRole('img', { name: 'Revenue and profit per day' })).toBeInTheDocument()
  })

  it('lists every day in a table, also the days without sales', async () => {
    const user = userEvent.setup()
    openAsManager('/admin/sales/report', { [LAST_30_DAYS]: [200, DECEMBER] })

    await user.click(await screen.findByText('Show the numbers per day'))

    const rows = screen.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(4)
    expect(within(rows[1]).getAllByText('$0.00')).toHaveLength(4)
    expect(within(rows[3]).getByText('-$40.00')).toBeInTheDocument()
    expect(within(rows[3]).getByText('-$60.00')).toBeInTheDocument()
  })

  it('shows a day in a tooltip when the pointer is over it', async () => {
    openAsManager('/admin/sales/report', { [LAST_30_DAYS]: [200, DECEMBER] })
    const chart = await screen.findByRole('img', { name: 'Revenue and profit per day' })

    fireEvent.mouseEnter(chart.querySelectorAll('.chart-hit')[0])

    const tip = document.querySelector('.chart-tip')
    expect(tip).toHaveTextContent('1 Dec 2026')
    expect(tip).toHaveTextContent('$200.00')
    expect(tip).toHaveTextContent('Profit$120.00')
  })

  it('calls a negative result a loss', async () => {
    openAsManager('/admin/sales/report', {
      [LAST_30_DAYS]: [200, { ...DECEMBER, totals: { revenue: 50, refunds: 100, cost: 10, profit: -60, orders: 1 } }],
    })

    expect(await screen.findByText('Loss')).toBeInTheDocument()
    expect(within(totals()).getByText('-$60.00')).toBeInTheDocument()
  })

  it('loads another range and keeps it in the address', async () => {
    const user = userEvent.setup()
    const fetchSpy = openAsManager('/admin/sales/report', {
      [LAST_30_DAYS]: [200, DECEMBER],
      [report('2026-12-01', '2026-12-04')]: [200, DECEMBER],
    })
    await screen.findByRole('img', { name: 'Revenue and profit per day' })

    const from = screen.getByLabelText('From')
    const to = screen.getByLabelText('To')
    await user.clear(from)
    await user.type(from, '2026-12-01')
    await user.clear(to)
    await user.type(to, '2026-12-04')
    await user.click(screen.getByRole('button', { name: 'Show report' }))

    await vi.waitFor(() =>
      expect(fetchSpy.mock.calls.map(([path]) => path)).toContain('/api/admin/sales/report?from=2026-12-01&to=2026-12-04'),
    )
  })

  it('does not ask the backend for a range that ends before it starts', async () => {
    const user = userEvent.setup()
    const fetchSpy = openAsManager('/admin/sales/report', { [LAST_30_DAYS]: [200, DECEMBER] })
    await screen.findByRole('img', { name: 'Revenue and profit per day' })
    const before = fetchSpy.mock.calls.length

    const to = screen.getByLabelText('To')
    await user.clear(to)
    await user.type(to, '2026-11-01')
    await user.click(screen.getByRole('button', { name: 'Show report' }))

    expect(screen.getByText('The end date cannot be before the start date')).toBeInTheDocument()
    expect(fetchSpy.mock.calls.length).toBe(before)
  })

  it('says so when nothing was sold or refunded', async () => {
    const empty = {
      ...DECEMBER,
      totals: { revenue: 0, refunds: 0, cost: 0, profit: 0, orders: 0 },
      days: [day('2026-12-01', 0, 0, 0, 0)],
    }
    openAsManager('/admin/sales/report', { [LAST_30_DAYS]: [200, empty] })

    expect(await screen.findByText('No sales or refunds in these dates.')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Revenue and profit per day' })).not.toBeInTheDocument()
  })

  it('shows the backend message for a range it refuses', async () => {
    openAsManager('/admin/sales/report?from=2025-01-01&to=2026-12-23', {
      [report('2025-01-01', '2026-12-23')]: [
        400,
        { status: 400, message: 'Validation failed', fieldErrors: { to: 'Choose at most one year' } },
      ],
    })

    expect(await screen.findByText('Choose at most one year')).toBeInTheDocument()
  })

  it('is only for sales managers', async () => {
    setToken('abc')
    mockApi({ 'GET /api/me': [200, USER] })
    renderApp('/admin/sales/report')

    expect(await screen.findByRole('heading', { name: 'Welcome' })).toBeInTheDocument()
  })
})
