import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

// SCRUM-80: the product manager's Invoices tab reuses the sales manager's pages with area="products".

const MANAGER = { ...USER, role: 'PRODUCT_MANAGER' }
const DECEMBER = 'GET /api/admin/products/invoices?from=2026-12-01&to=2026-12-31&page=0&size=20'
const PDF = '/api/admin/products/invoices/3/pdf'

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
  ...ROW,
  customerTaxId: '12345678901',
  billingAddress: 'Kadikoy, Istanbul',
  shippingAddress: 'Tuzla, Istanbul',
  cardLast4: '1111',
  lines: [{ productName: 'Basic Tee', variantLabel: 'M / Black', quantity: 2, unitPrice: 79.9, lineTotal: 159.8 }],
}

function openAsProductManager(path, routes) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], ...routes })
  renderApp(path)
  return fetchSpy
}

/** Every request sent so far, as paths. */
function requests(fetchSpy) {
  return fetchSpy.mock.calls.map(([path]) => path)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Product manager invoices (SCRUM-80)', () => {
  it('lists invoices from the product manager\'s own backend path, in an Invoices tab', async () => {
    const fetchSpy = openAsProductManager('/admin/products/invoices?from=2026-12-01&to=2026-12-31', {
      [DECEMBER]: [200, { content: [ROW], page: 0, size: 20, totalElements: 1, totalPages: 1 }],
    })

    const row = await screen.findByRole('row', { name: 'Invoice INV-2026-000042' })
    const tabs = screen.getByRole('navigation', { name: 'Product management' })
    expect(within(tabs).getByRole('link', { name: 'Invoices' })).toHaveClass('active')
    expect(within(row).getByRole('link', { name: 'Open invoice INV-2026-000042' })).toHaveAttribute(
      'href',
      '/admin/products/invoices/3',
    )
    expect(requests(fetchSpy).some((path) => path.startsWith('/api/admin/sales'))).toBe(false)
  })

  it('opens one invoice, links back to the product manager\'s list and downloads its PDF', async () => {
    const fetchSpy = openAsProductManager('/admin/products/invoices/3', {
      'GET /api/admin/products/invoices/3': [200, INVOICE],
      [`GET ${PDF}`]: [200, 'pdf'],
    })
    // jsdom has no file downloads: record what would be saved instead.
    URL.createObjectURL = vi.fn(() => 'blob:invoice')
    URL.revokeObjectURL = vi.fn()
    const clicked = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clicked.push({ href: this.href, download: this.download })
    })

    expect(await screen.findByRole('heading', { name: 'Invoice INV-2026-000042' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Back to invoices' })).toHaveAttribute('href', '/admin/products/invoices')

    await userEvent.click(screen.getByRole('button', { name: 'Download PDF' }))

    expect(clicked).toEqual([{ href: 'blob:invoice', download: 'INV-2026-000042.pdf' }])
    expect(requests(fetchSpy)).toContain(PDF)
    expect(requests(fetchSpy).some((path) => path.startsWith('/api/admin/sales'))).toBe(false)
    delete URL.createObjectURL
    delete URL.revokeObjectURL
  })

  it('does not show the sales manager\'s Prices tab to the product manager', async () => {
    openAsProductManager('/admin/products/invoices?from=2026-12-01&to=2026-12-31', {
      [DECEMBER]: [200, { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }],
    })

    const tabs = await screen.findByRole('navigation', { name: 'Product management' })
    expect(within(tabs).queryByRole('link', { name: 'Prices' })).not.toBeInTheDocument()
  })
})
