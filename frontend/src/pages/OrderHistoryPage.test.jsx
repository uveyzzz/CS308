import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../api/client'
import { USER, mockApi, renderApp } from '../test/renderApp'

const FIRST_PAGE = 'GET /api/orders/mine?page=0&size=10'

// Times at noon UTC, so the shown date is the same in every time zone the tests run in.
const NEW_ORDER = {
  id: 12,
  status: 'PROCESSING',
  totalAmount: 300,
  createdAt: '2026-12-03T12:00:00Z',
  deliveredAt: null,
  shippingAddress: 'Tuzla, Istanbul',
  invoiceNumber: 'INV-2026-000012',
  items: [
    { variantId: 5, productName: 'Hoodie', variantLabel: 'L / Grey', quantity: 1, unitPrice: 200, lineTotal: 200 },
    { variantId: 6, productName: 'Socks', variantLabel: 'M / White', quantity: 2, unitPrice: 50, lineTotal: 100 },
  ],
}

const OLD_ORDER = {
  id: 4,
  status: 'DELIVERED',
  totalAmount: 150,
  createdAt: '2026-11-18T12:00:00Z',
  deliveredAt: '2026-11-20T12:00:00Z',
  shippingAddress: 'Tuzla, Istanbul',
  // Placed before invoices existed (SCRUM-36), so it has none.
  invoiceNumber: null,
  items: [{ variantId: 1, productName: 'Basic Tee', variantLabel: 'M / Black', quantity: 1, unitPrice: 150, lineTotal: 150 }],
}

function page(orders, { number = 0, totalPages = 1 } = {}) {
  return [200, { content: orders, page: number, size: 10, totalElements: orders.length, totalPages }]
}

function orderCard(id) {
  return screen.getByRole('article', { name: `Order #${id}` })
}

describe('OrderHistoryPage', () => {
  beforeEach(() => setToken('abc'))

  it('lists the orders newest first with their status and lines (requirement 3)', async () => {
    mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([NEW_ORDER, OLD_ORDER]) })
    renderApp('/account/orders')

    const cards = await screen.findAllByRole('article')
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual(['Order #12', 'Order #4'])

    const newest = orderCard(12)
    expect(within(newest).getByText('Processing')).toHaveClass('order-status--processing')
    expect(within(newest).getByText('Placed on 3 Dec 2026')).toBeInTheDocument()
    expect(within(newest).getByText('Hoodie')).toBeInTheDocument()
    expect(within(newest).getByText('M / White · 2 × $50.00')).toBeInTheDocument()
    expect(within(newest).getByText('$300.00')).toBeInTheDocument()
    expect(within(newest).queryByText(/Delivered on/)).not.toBeInTheDocument()
  })

  it('shows the delivery date of a delivered order', async () => {
    mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([OLD_ORDER]) })
    renderApp('/account/orders')

    const card = await screen.findByRole('article', { name: 'Order #4' })
    expect(within(card).getByText('Delivered')).toHaveClass('order-status--delivered')
    expect(within(card).getByText('Delivered on 20 Nov 2026')).toBeInTheDocument()
  })

  // The acceptance criterion: a status change made by a product manager shows after a refresh.
  it('shows the new status after the page is loaded again', async () => {
    mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([NEW_ORDER]) })
    renderApp('/account/orders')
    expect(within(await screen.findByRole('article', { name: 'Order #12' })).getByText('Processing')).toBeInTheDocument()
    cleanup()

    mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([{ ...NEW_ORDER, status: 'IN_TRANSIT' }]) })
    renderApp('/account/orders')
    expect(within(await screen.findByRole('article', { name: 'Order #12' })).getByText('In transit')).toBeInTheDocument()
  })

  it('tells a customer without orders how to start', async () => {
    mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([], { totalPages: 0 }) })
    renderApp('/account/orders')

    expect(await screen.findByText('You have not placed any orders yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start shopping' })).toHaveAttribute('href', '/products')
  })

  it('shows an error when the orders cannot be loaded', async () => {
    mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: [500, { status: 500, message: 'Server error' }] })
    renderApp('/account/orders')

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your orders: Server error')
  })

  it('loads older orders page by page', async () => {
    mockApi({
      'GET /api/me': [200, USER],
      [FIRST_PAGE]: page([NEW_ORDER], { totalPages: 2 }),
      'GET /api/orders/mine?page=1&size=10': page([OLD_ORDER], { number: 1, totalPages: 2 }),
    })
    const user = userEvent.setup()
    renderApp('/account/orders')

    await screen.findByRole('article', { name: 'Order #12' })
    expect(screen.getByRole('button', { name: 'Newer' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Older' }))

    expect(await screen.findByRole('article', { name: 'Order #4' })).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Older' })).toBeDisabled()
  })

  it('is linked from the account menu for customers', async () => {
    mockApi({ 'GET /api/me': [200, USER] })
    renderApp('/')

    expect(await screen.findByRole('link', { name: 'My orders' })).toHaveAttribute('href', '/account/orders')
  })

  it('is not offered to staff, who cannot buy', async () => {
    mockApi({ 'GET /api/me': [200, { ...USER, role: 'SALES_MANAGER' }] })
    renderApp('/account/orders')

    // ProtectedRoute sends other roles to the home page.
    expect(await screen.findByRole('link', { name: 'My profile' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'My orders' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'My orders' })).not.toBeInTheDocument()
  })

  it('asks a guest to log in first', async () => {
    setToken(null)
    mockApi()
    renderApp('/account/orders')

    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
  })

  // SCRUM-36 is merged, so each order links to its invoice.
  describe('invoice link', () => {
    const PDF_ROUTE = 'GET /api/orders/12/invoice/pdf'
    let saved

    beforeEach(() => {
      saved = []
      // jsdom has no file downloads: record what would be saved instead.
      URL.createObjectURL = vi.fn(() => 'blob:invoice')
      URL.revokeObjectURL = vi.fn()
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function record() {
        saved.push({ href: this.getAttribute('href'), fileName: this.download })
      })
    })

    afterEach(() => {
      delete URL.createObjectURL
      delete URL.revokeObjectURL
    })

    it('is shown for orders that have an invoice', async () => {
      mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([NEW_ORDER, OLD_ORDER]) })
      renderApp('/account/orders')

      const withInvoice = await screen.findByRole('article', { name: 'Order #12' })
      expect(within(withInvoice).getByRole('button', { name: 'Invoice INV-2026-000012 (PDF)' })).toBeInTheDocument()
      expect(within(orderCard(4)).queryByRole('button', { name: /Invoice/ })).not.toBeInTheDocument()
    })

    it('downloads the PDF with the login token, named after the invoice', async () => {
      const fetchSpy = mockApi({
        'GET /api/me': [200, USER],
        [FIRST_PAGE]: page([NEW_ORDER]),
        [PDF_ROUTE]: [200, '%PDF-1.4'],
      })
      const user = userEvent.setup()
      renderApp('/account/orders')

      await user.click(await screen.findByRole('button', { name: 'Invoice INV-2026-000012 (PDF)' }))

      await vi.waitFor(() => expect(saved).toEqual([{ href: 'blob:invoice', fileName: 'INV-2026-000012.pdf' }]))
      const [, options] = fetchSpy.mock.calls.find(([path]) => path === '/api/orders/12/invoice/pdf')
      expect(options.headers.Authorization).toBe('Bearer abc')
    })

    it('says so when the invoice cannot be downloaded', async () => {
      mockApi({
        'GET /api/me': [200, USER],
        [FIRST_PAGE]: page([NEW_ORDER]),
        [PDF_ROUTE]: [404, { status: 404, message: 'Invoice not found' }],
      })
      const user = userEvent.setup()
      renderApp('/account/orders')

      await user.click(await screen.findByRole('button', { name: 'Invoice INV-2026-000012 (PDF)' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Could not download the invoice: Invoice not found')
      expect(saved).toEqual([])
    })
  })

  // SCRUM-61: an order can be cancelled until it leaves the store.
  describe('cancel order', () => {
    const CANCEL_ROUTE = 'POST /api/orders/12/cancel'

    /** Order #12 is PROCESSING at first, then laterStatus once the cancel request has been sent. */
    function mockCancel(cancelResponse, laterStatus) {
      const routes = { 'GET /api/me': [200, USER], [FIRST_PAGE]: page([NEW_ORDER]), [CANCEL_ROUTE]: cancelResponse }
      const fetchSpy = mockApi(routes)
      const answer = fetchSpy.getMockImplementation()
      let sent = false
      fetchSpy.mockImplementation(async (path, options) => {
        if (options.method === 'POST') sent = true
        if (sent && `GET ${path}` === FIRST_PAGE) {
          const [status, body] = page([{ ...NEW_ORDER, status: laterStatus }])
          return new Response(JSON.stringify(body), { status })
        }
        return answer(path, options)
      })
      return fetchSpy
    }

    function cancelRequests(fetchSpy) {
      return fetchSpy.mock.calls.filter(([, options]) => options.method === 'POST')
    }

    it('is offered only while the order is processing', async () => {
      const others = ['IN_TRANSIT', 'DELIVERED', 'CANCELLED'].map((status, i) => ({ ...NEW_ORDER, id: 20 + i, status }))
      mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([NEW_ORDER, ...others]) })
      renderApp('/account/orders')

      const processing = await screen.findByRole('article', { name: 'Order #12' })
      expect(within(processing).getByRole('button', { name: 'Cancel order' })).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: 'Cancel order' })).toHaveLength(1)
    })

    it('asks first and sends nothing when the customer keeps the order', async () => {
      const fetchSpy = mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([NEW_ORDER]) })
      const user = userEvent.setup()
      renderApp('/account/orders')

      await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
      expect(screen.getByText('Cancel this order? The money goes back to your card. This cannot be undone.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Keep order' })).toHaveFocus()
      await user.click(screen.getByRole('button', { name: 'Keep order' }))

      expect(screen.getByRole('button', { name: 'Cancel order' })).toBeInTheDocument()
      expect(cancelRequests(fetchSpy)).toEqual([])
    })

    it('shows the order as cancelled after the customer confirms', async () => {
      const fetchSpy = mockCancel([200, { id: 12, status: 'CANCELLED', deliveredAt: null }], 'CANCELLED')
      const user = userEvent.setup()
      renderApp('/account/orders')

      await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
      await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }))

      expect(await screen.findByText('Cancelled')).toHaveClass('order-status--cancelled')
      expect(within(orderCard(12)).getByRole('status')).toHaveTextContent('Your order was cancelled and the money goes back to your card.')
      expect(screen.queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument()
      expect(cancelRequests(fetchSpy)).toHaveLength(1)
    })

    it('says why and shows the new status when the order was shipped in the meantime', async () => {
      const message = 'This order is already on its way, so it cannot be cancelled'
      mockCancel([409, { status: 409, message }], 'IN_TRANSIT')
      const user = userEvent.setup()
      renderApp('/account/orders')

      await user.click(await screen.findByRole('button', { name: 'Cancel order' }))
      await user.click(screen.getByRole('button', { name: 'Yes, cancel it' }))

      expect(await screen.findByText('In transit')).toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent(`Could not cancel the order: ${message}`)
      expect(screen.queryByRole('button', { name: 'Cancel order' })).not.toBeInTheDocument()
    })
  })

  // SCRUM-66: products of a delivered order can be returned; the backend says how many.
  describe('return a product', () => {
    const LINE = { ...OLD_ORDER.items[0], orderItemId: 9, quantity: 3, lineTotal: 450, returnableQuantity: 2, returns: [] }
    const DELIVERED = { ...OLD_ORDER, items: [LINE] }
    const RETURN_ROUTE = 'POST /api/orders/4/returns'

    async function openForm(user) {
      await user.click(await screen.findByRole('button', { name: 'Return Basic Tee' }))
      return screen.getByRole('form', { name: 'Return Basic Tee' })
    }

    it('is offered only when the backend says something can be returned', async () => {
      mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([DELIVERED, NEW_ORDER]) })
      renderApp('/account/orders')

      expect(await screen.findByRole('button', { name: 'Return Basic Tee' })).toBeInTheDocument()
      expect(within(orderCard(12)).queryByRole('button', { name: /^Return/ })).not.toBeInTheDocument()
    })

    it('sends the chosen quantity and reason, and shows the refund first', async () => {
      const fetchSpy = mockApi({
        'GET /api/me': [200, USER],
        [FIRST_PAGE]: page([DELIVERED]),
        [RETURN_ROUTE]: [201, { id: 3, status: 'REQUESTED' }],
      })
      const user = userEvent.setup()
      renderApp('/account/orders')

      const form = await openForm(user)
      expect(within(form).getAllByRole('option').map((o) => o.textContent)).toEqual(['1', '2'])
      await user.selectOptions(within(form).getByLabelText('Quantity'), '2')
      expect(within(form).getByText(/You will get \$300\.00 back/)).toBeInTheDocument()
      await user.type(within(form).getByLabelText('Reason (optional)'), 'Too small')
      await user.click(within(form).getByRole('button', { name: 'Request return' }))

      await vi.waitFor(() => expect(screen.queryByRole('form', { name: 'Return Basic Tee' })).not.toBeInTheDocument())
      const [, options] = fetchSpy.mock.calls.find(([path]) => path === '/api/orders/4/returns')
      expect(JSON.parse(options.body)).toEqual({ orderItemId: 9, quantity: 2, reason: 'Too small' })
      // The list is loaded again to show the new return.
      expect(fetchSpy.mock.calls.filter(([path]) => path.startsWith('/api/orders/mine')).length).toBe(2)
    })

    it('says why when the return is refused', async () => {
      const message = 'Products can be returned within 30 days of the purchase'
      mockApi({ 'GET /api/me': [200, USER], [FIRST_PAGE]: page([DELIVERED]), [RETURN_ROUTE]: [409, { status: 409, message }] })
      const user = userEvent.setup()
      renderApp('/account/orders')

      await user.click(within(await openForm(user)).getByRole('button', { name: 'Request return' }))

      expect(await screen.findByRole('alert')).toHaveTextContent(message)
    })

    it('shows where each return is', async () => {
      const returns = [
        { id: 1, quantity: 1, status: 'REFUNDED', refundAmount: 150, invoiceNumber: 'RET-2026-000001' },
        { id: 2, quantity: 2, status: 'APPROVED', refundAmount: 300 },
      ]
      mockApi({
        'GET /api/me': [200, USER],
        [FIRST_PAGE]: page([{ ...DELIVERED, items: [{ ...LINE, returnableQuantity: 0, returns }] }]),
      })
      renderApp('/account/orders')

      expect(await screen.findByText('1 × Refunded ($150.00)')).toBeInTheDocument()
      expect(screen.getByText('2 × Return approved, please send the product back ($300.00)')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Return Basic Tee' })).not.toBeInTheDocument()
      // Only the refunded return has an invoice (SCRUM-76).
      expect(screen.getAllByRole('button', { name: /^Return invoice/ })).toHaveLength(1)
      expect(screen.getByRole('button', { name: 'Return invoice RET-2026-000001 (PDF)' })).toBeInTheDocument()
    })

    it('says so when the return invoice cannot be downloaded', async () => {
      const returns = [{ id: 1, quantity: 1, status: 'REFUNDED', refundAmount: 150, invoiceNumber: 'RET-2026-000001' }]
      mockApi({
        'GET /api/me': [200, USER],
        [FIRST_PAGE]: page([{ ...DELIVERED, items: [{ ...LINE, returnableQuantity: 0, returns }] }]),
        'GET /api/orders/4/returns/1/invoice/pdf': [404, { status: 404, message: 'Invoice not found' }],
      })
      const user = userEvent.setup()
      renderApp('/account/orders')

      await user.click(await screen.findByRole('button', { name: 'Return invoice RET-2026-000001 (PDF)' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Invoice not found')
    })
  })
})
