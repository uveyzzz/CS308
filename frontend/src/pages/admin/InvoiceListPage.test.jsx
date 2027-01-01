import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'SALES_MANAGER' }
const list = (from, to, page = 0) => `GET /api/admin/sales/invoices?from=${from}&to=${to}&page=${page}&size=20`
const DECEMBER = list('2026-12-01', '2026-12-31')

// Invoice of order #42, issued on 5 Dec 2026 at 12:30 in Istanbul (09:30 UTC).
const INVOICE = {
  invoiceId: 3,
  invoiceNumber: 'INV-2026-000042',
  issuedAt: '2026-12-05T09:30:00Z',
  orderId: 42,
  customerName: 'Ali Veli',
  customerEmail: 'ali@test.com',
  totalAmount: 279.8,
  orderStatus: 'IN_TRANSIT',
}

function pageOf(rows, totalPages = 1) {
  return [200, { content: rows, page: 0, size: 20, totalElements: rows.length, totalPages }]
}

/** Logs in as a sales manager and opens the address. Returns the fetch spy. */
function openAsManager(path, routes) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], ...routes })
  renderApp(path)
  return fetchSpy
}

/** The invoice-list requests sent so far, as paths. */
function listRequests(fetchSpy) {
  return fetchSpy.mock.calls.map(([path]) => path).filter((path) => path.startsWith('/api/admin/sales/invoices'))
}

describe('InvoiceListPage (SCRUM-63)', () => {
  beforeEach(() => {
    // "Today" is 23 Dec 2026, so the default range is 24 Nov to 23 Dec.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 15, 0) })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens on the last 30 days from the sales management link', async () => {
    openAsManager('/admin/sales', { [list('2026-11-24', '2026-12-23')]: pageOf([INVOICE]) })

    expect(await screen.findByRole('row', { name: 'Invoice INV-2026-000042' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Invoices' })).toHaveClass('active')
    expect(screen.getByLabelText('From')).toHaveValue('2026-11-24')
    expect(screen.getByLabelText('To')).toHaveValue('2026-12-23')
    expect(screen.getByText('1 invoice from 24 Nov 2026 to 23 Dec 2026, newest first.')).toBeInTheDocument()
  })

  it('shows the invoice number, date, customer, order, status and total of each invoice', async () => {
    openAsManager('/admin/sales/invoices?from=2026-12-01&to=2026-12-31', { [DECEMBER]: pageOf([INVOICE]) })

    const row = await screen.findByRole('row', { name: 'Invoice INV-2026-000042' })
    expect(within(row).getByText('INV-2026-000042')).toBeInTheDocument()
    // Shown on the store's clock (Istanbul), the same days the range is searched by.
    expect(within(row).getByText('5 Dec 2026, 12:30')).toBeInTheDocument()
    expect(within(row).getByText('Ali Veli')).toBeInTheDocument()
    expect(within(row).getByText('ali@test.com')).toBeInTheDocument()
    expect(within(row).getByText('#42')).toBeInTheDocument()
    expect(within(row).getByText('In transit')).toBeInTheDocument()
    expect(within(row).getByText('$279.80')).toBeInTheDocument()
  })

  it('searches a new range from its first page', async () => {
    const fetchSpy = openAsManager('/admin/sales/invoices?from=2026-12-01&to=2026-12-31&page=2', {
      [list('2026-12-01', '2026-12-31', 1)]: pageOf([INVOICE], 2),
      [list('2026-12-05', '2026-12-06')]: pageOf([INVOICE]),
    })
    await screen.findByRole('row', { name: 'Invoice INV-2026-000042' })

    // Date inputs are filled in like the browser does it: the whole value at once.
    const from = screen.getByLabelText('From')
    const to = screen.getByLabelText('To')
    await userEvent.clear(from)
    await userEvent.type(from, '2026-12-05')
    await userEvent.clear(to)
    await userEvent.type(to, '2026-12-06')
    await userEvent.click(screen.getByRole('button', { name: 'Show invoices' }))

    expect(await screen.findByText('1 invoice from 5 Dec 2026 to 6 Dec 2026, newest first.')).toBeInTheDocument()
    expect(listRequests(fetchSpy).at(-1)).toBe('/api/admin/sales/invoices?from=2026-12-05&to=2026-12-06&page=0&size=20')
  })

  it('does not search when the end date is before the start date', async () => {
    const fetchSpy = openAsManager('/admin/sales/invoices?from=2026-12-01&to=2026-12-31', { [DECEMBER]: pageOf([]) })
    await screen.findByText('No invoices in these dates.')
    const before = listRequests(fetchSpy).length

    const to = screen.getByLabelText('To')
    await userEvent.clear(to)
    await userEvent.type(to, '2026-11-15')
    await userEvent.click(screen.getByRole('button', { name: 'Show invoices' }))

    expect(screen.getByText('The end date cannot be before the start date')).toBeInTheDocument()
    expect(to).toHaveAttribute('aria-invalid', 'true')
    expect(listRequests(fetchSpy)).toHaveLength(before)
  })

  it('shows a date the backend refused under its field', async () => {
    openAsManager('/admin/sales/invoices?from=2026-12-01&to=2026-12-31', {
      [DECEMBER]: [400, { status: 400, message: 'Validation failed', fieldErrors: { to: 'Use a date like 2026-12-01' } }],
    })

    expect(await screen.findByText('Use a date like 2026-12-01')).toBeInTheDocument()
    expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load invoices: Validation failed')
  })

  it('pages through a long list and keeps the range', async () => {
    const fetchSpy = openAsManager('/admin/sales/invoices?from=2026-12-01&to=2026-12-31', {
      [DECEMBER]: pageOf([INVOICE], 2),
      [list('2026-12-01', '2026-12-31', 1)]: pageOf([{ ...INVOICE, invoiceId: 2, invoiceNumber: 'INV-2026-000041' }], 2),
    })
    await screen.findByText('Page 1 of 2')

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByRole('row', { name: 'Invoice INV-2026-000041' })).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(listRequests(fetchSpy).at(-1)).toBe('/api/admin/sales/invoices?from=2026-12-01&to=2026-12-31&page=1&size=20')
  })

  // SCRUM-76: refunds have their own invoices in the same list.
  describe('kind of invoice', () => {
    const REFUND = {
      ...INVOICE,
      invoiceId: 9,
      invoiceNumber: 'RET-2026-000003',
      totalAmount: 79.9,
      orderStatus: 'DELIVERED',
      type: 'RETURN',
    }
    const RANGE = '/admin/sales/invoices?from=2026-12-01&to=2026-12-31'

    it('marks a return invoice and shows its amount with a minus', async () => {
      openAsManager(RANGE, { [DECEMBER]: pageOf([{ ...INVOICE, type: 'SALE' }, REFUND]) })

      const refund = await screen.findByRole('row', { name: 'Invoice RET-2026-000003' })
      expect(within(refund).getByText('Return')).toBeInTheDocument()
      expect(within(refund).getByText('-$79.90')).toBeInTheDocument()
      const sale = screen.getByRole('row', { name: 'Invoice INV-2026-000042' })
      expect(within(sale).queryByText('Return')).not.toBeInTheDocument()
      expect(within(sale).getByText('$279.80')).toBeInTheDocument()
    })

    it('filters by kind and keeps the dates', async () => {
      openAsManager(RANGE, {
        [DECEMBER]: pageOf([INVOICE, REFUND]),
        [`${DECEMBER}&type=RETURN`]: pageOf([REFUND]),
      })
      await screen.findByRole('row', { name: 'Invoice INV-2026-000042' })
      expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true')

      await userEvent.click(screen.getByRole('button', { name: 'Returns' }))

      expect(await screen.findByText('1 return invoice from 1 Dec 2026 to 31 Dec 2026, newest first.')).toBeInTheDocument()
      expect(screen.queryByRole('row', { name: 'Invoice INV-2026-000042' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Returns' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('keeps the kind when the dates change', async () => {
      const fetchSpy = openAsManager(`${RANGE}&type=SALE`, { [`${DECEMBER}&type=SALE`]: pageOf([INVOICE]) })
      await screen.findByRole('row', { name: 'Invoice INV-2026-000042' })

      const from = screen.getByLabelText('From')
      await userEvent.clear(from)
      await userEvent.type(from, '2026-12-05')
      await userEvent.click(screen.getByRole('button', { name: 'Show invoices' }))

      await vi.waitFor(() =>
        expect(listRequests(fetchSpy).at(-1)).toBe(
          '/api/admin/sales/invoices?from=2026-12-05&to=2026-12-31&page=0&size=20&type=SALE',
        ),
      )
    })
  })
})
