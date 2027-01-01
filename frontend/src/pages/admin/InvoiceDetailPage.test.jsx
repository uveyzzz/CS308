import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'SALES_MANAGER' }
const DECEMBER = 'GET /api/admin/sales/invoices?from=2026-12-01&to=2026-12-31&page=0&size=20'
const PDF = '/api/admin/sales/invoices/3/pdf'

const ROW = {
  invoiceId: 3,
  invoiceNumber: 'INV-2026-000042',
  issuedAt: '2026-12-05T09:30:00Z',
  orderId: 42,
  customerName: 'Ali Veli',
  customerEmail: 'ali@test.com',
  totalAmount: 159.8,
  orderStatus: 'DELIVERED',
}

const INVOICE = {
  invoiceId: 3,
  invoiceNumber: 'INV-2026-000042',
  issuedAt: '2026-12-05T09:30:00Z',
  orderId: 42,
  customerName: 'Ali Veli',
  customerEmail: 'ali@test.com',
  customerTaxId: '12345678901',
  billingAddress: 'Kadikoy, Istanbul',
  shippingAddress: 'Tuzla, Istanbul',
  cardLast4: '1111',
  lines: [{ productName: 'Basic Tee', variantLabel: 'M / Black', quantity: 2, unitPrice: 79.9, lineTotal: 159.8 }],
  totalAmount: 159.8,
}

/** Logs in as a sales manager and opens the address. Returns the fetch spy. */
function openAsManager(path, routes) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], ...routes })
  renderApp(path)
  return fetchSpy
}

describe('InvoiceDetailPage (SCRUM-68)', () => {
  it('opens an invoice from the list and goes back to the same dates', async () => {
    openAsManager('/admin/sales/invoices?from=2026-12-01&to=2026-12-31', {
      [DECEMBER]: [200, { content: [ROW], totalElements: 1, totalPages: 1 }],
      'GET /api/admin/sales/invoices/3': [200, INVOICE],
    })

    await userEvent.click(await screen.findByRole('link', { name: 'Open invoice INV-2026-000042' }))
    expect(await screen.findByRole('heading', { name: 'Invoice INV-2026-000042' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: '← Back to invoices' }))
    expect(await screen.findByRole('row', { name: 'Invoice INV-2026-000042' })).toBeInTheDocument()
    expect(screen.getByLabelText('From')).toHaveValue('2026-12-01')
    expect(screen.getByLabelText('To')).toHaveValue('2026-12-31')
  })

  it('shows everything on the invoice', async () => {
    openAsManager('/admin/sales/invoices/3', { 'GET /api/admin/sales/invoices/3': [200, INVOICE] })

    const invoice = await screen.findByRole('article', { name: 'Invoice INV-2026-000042' })
    expect(within(invoice).getByText('Issued 5 Dec 2026, 12:30 · Order #42 · Paid with card ending 1111')).toBeInTheDocument()
    expect(within(invoice).getByText(/Ali Veli/)).toBeInTheDocument()
    expect(within(invoice).getByText(/ali@test\.com/)).toBeInTheDocument()
    expect(within(invoice).getByText(/Tax ID: 12345678901/)).toBeInTheDocument()
    expect(within(invoice).getByText(/Kadikoy, Istanbul/)).toBeInTheDocument()
    expect(within(invoice).getByText('Tuzla, Istanbul')).toBeInTheDocument()
    const line = within(invoice).getByRole('row', { name: /Basic Tee/ })
    expect(within(line).getByText('M / Black')).toBeInTheDocument()
    expect(within(line).getByText('2')).toBeInTheDocument()
    expect(within(line).getByText('$79.90')).toBeInTheDocument()
    expect(within(invoice).getByLabelText('Total paid')).toHaveTextContent('$159.80')
  })

  it('downloads the PDF under the invoice number', async () => {
    const fetchSpy = openAsManager('/admin/sales/invoices/3', {
      'GET /api/admin/sales/invoices/3': [200, INVOICE],
      [`GET ${PDF}`]: [200, 'pdf'],
    })
    // jsdom has no file downloads: record what would be saved instead.
    URL.createObjectURL = vi.fn(() => 'blob:invoice')
    URL.revokeObjectURL = vi.fn()
    const clicked = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clicked.push({ href: this.href, download: this.download })
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))

    expect(clicked).toEqual([{ href: 'blob:invoice', download: 'INV-2026-000042.pdf' }])
    const request = fetchSpy.mock.calls.find(([path]) => path === PDF)
    expect(request[1].headers.Authorization).toBe('Bearer abc')
    delete URL.createObjectURL
    delete URL.revokeObjectURL
  })

  it('says so when the PDF cannot be downloaded', async () => {
    openAsManager('/admin/sales/invoices/3', {
      'GET /api/admin/sales/invoices/3': [200, INVOICE],
      [`GET ${PDF}`]: [500, { status: 500, message: 'Unexpected error' }],
    })

    await userEvent.click(await screen.findByRole('button', { name: 'Download PDF' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not download the invoice: Unexpected error')
  })

  it('prints the invoice with the browser', async () => {
    openAsManager('/admin/sales/invoices/3', { 'GET /api/admin/sales/invoices/3': [200, INVOICE] })
    const print = vi.spyOn(window, 'print').mockImplementation(() => {})

    await userEvent.click(await screen.findByRole('button', { name: 'Print' }))

    expect(print).toHaveBeenCalledTimes(1)
  })

  it('says when an invoice does not exist', async () => {
    openAsManager('/admin/sales/invoices/999', {
      'GET /api/admin/sales/invoices/999': [404, { status: 404, message: 'Invoice not found' }],
    })

    expect(await screen.findByRole('alert')).toHaveTextContent('This invoice does not exist.')
    expect(screen.getByRole('link', { name: '← Back to invoices' })).toHaveAttribute('href', '/admin/sales/invoices')
  })

  it('shows a return invoice as a refund (SCRUM-76)', async () => {
    openAsManager('/admin/sales/invoices/9', {
      'GET /api/admin/sales/invoices/9': [
        200,
        { ...INVOICE, invoiceId: 9, invoiceNumber: 'RET-2026-000003', totalAmount: 79.9, type: 'RETURN' },
      ],
    })

    expect(await screen.findByRole('heading', { name: 'Return invoice RET-2026-000003' })).toBeInTheDocument()
    expect(screen.getByText(/Refunded to card ending 1111/)).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Total refund' })).toHaveTextContent('$79.90')
    expect(screen.queryByText(/Paid with card/)).not.toBeInTheDocument()
  })
})
