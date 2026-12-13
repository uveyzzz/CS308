import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../api/client'
import { USER, mockApi, renderApp } from '../test/renderApp'

// The logged-in customer's saved cart (SCRUM-24): 2 × 39.90 + 1 × 79.50 = 159.30
const CART = [
  { variantId: 7, productId: 2, slug: 'linen-shirt', name: 'Linen Shirt', size: 'M', color: 'White', price: 39.9, image: '', quantity: 2, maxStock: 5 },
  { variantId: 9, productId: 3, slug: 'denim-jacket', name: 'Denim Jacket', size: 'L', color: 'Blue', price: 79.5, image: '', quantity: 1, maxStock: 1 },
]

const ORDER = {
  id: 42,
  status: 'PROCESSING',
  totalAmount: 159.3,
  cardLast4: '1111',
  createdAt: '2026-12-05T12:00:00Z',
  items: [
    { variantId: 7, productName: 'Linen Shirt', variantLabel: 'M / White', quantity: 2, unitPrice: 39.9, lineTotal: 79.8 },
    { variantId: 9, productName: 'Denim Jacket', variantLabel: 'L / Blue', quantity: 1, unitPrice: 79.5, lineTotal: 79.5 },
  ],
  invoiceId: 5,
  invoiceNumber: 'INV-2026-000042',
}

const INVOICE = {
  invoiceId: 5,
  invoiceNumber: 'INV-2026-000042',
  issuedAt: '2026-12-05T12:00:00Z',
  orderId: 42,
  customerName: 'Ada Lovelace',
  customerEmail: 'ada@example.com',
  billingAddress: 'Istanbul',
  shippingAddress: 'Istanbul',
  cardLast4: '1111',
  lines: ORDER.items.map(({ productName, variantLabel, quantity, unitPrice, lineTotal }) => ({
    productName,
    variantLabel,
    quantity,
    unitPrice,
    lineTotal,
  })),
  totalAmount: 159.3,
}

const CUSTOMER = { ...USER, taxId: '12345678901' }
const BASE = { 'GET /api/me': [200, CUSTOMER], 'GET /api/cart': [200, CART] }
const SUCCESS = {
  ...BASE,
  'POST /api/orders': [201, ORDER],
  'DELETE /api/cart': [204],
  'GET /api/orders/42/invoice': [200, INVOICE],
}

/** The JSON body of the first request to the path. */
function sentBody(fetchSpy, method, path) {
  const call = fetchSpy.mock.calls.find(([p, options]) => p === path && options.method === method)
  return call ? JSON.parse(call[1].body) : undefined
}

function requests(fetchSpy, method, path) {
  return fetchSpy.mock.calls.filter(([p, options]) => p === path && options.method === method)
}

async function fillCard(user, { number = '4111 1111 1111 1111', expiry = '12/30', cvv = '123' } = {}) {
  await user.type(screen.getByLabelText('Card number'), number)
  await user.type(screen.getByLabelText('Expiry date (MM/YY)'), expiry)
  await user.type(screen.getByLabelText('CVV'), cvv)
}

function payButton() {
  return screen.getByRole('button', { name: /Pay|Processing/ })
}

describe('CheckoutPage', () => {
  beforeEach(() => setToken('abc'))

  it('sends a guest to the login page first', async () => {
    setToken(null)
    mockApi()
    renderApp('/checkout')
    expect(await screen.findByRole('heading', { name: /log in/i })).toBeInTheDocument()
  })

  it('shows the order summary and fills in the home address and name from the profile', async () => {
    mockApi(BASE)
    renderApp('/checkout')

    const summary = await screen.findByRole('complementary', { name: 'Order summary' })
    expect(await within(summary).findByText('Linen Shirt')).toBeInTheDocument()
    expect(within(summary).getByText('M / White · 2 × $39.90')).toBeInTheDocument()
    expect(within(summary).getByText('$79.80')).toBeInTheDocument()
    expect(within(summary).getByLabelText('Order total')).toHaveTextContent('$159.30')
    expect(within(summary).getByText('Total (3 items)')).toBeInTheDocument()

    expect(screen.getByLabelText('Shipping address')).toHaveValue('Istanbul')
    expect(screen.getByLabelText('Name on card')).toHaveValue('Ada Lovelace')
    expect(screen.getByLabelText('Billing address is the same as shipping')).toBeChecked()
    expect(screen.queryByLabelText('Billing address')).not.toBeInTheDocument()
    expect(payButton()).toHaveTextContent('Pay $159.30')
  })

  it('has nothing to pay for when the cart is empty', async () => {
    mockApi({ ...BASE, 'GET /api/cart': [200, []] })
    renderApp('/checkout')

    expect(await screen.findByText('Your cart is empty.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse products' })).toHaveAttribute('href', '/products')
    expect(screen.queryByRole('button', { name: /Pay/ })).not.toBeInTheDocument()
  })

  it('waits for the saved cart after a refresh instead of calling it empty', async () => {
    const waiting = []
    const fetchSpy = mockApi(BASE)
    const realFetch = fetchSpy.getMockImplementation()
    fetchSpy.mockImplementation((path, options) =>
      path === '/api/cart' && options.method === 'GET'
        ? new Promise((resolve) => waiting.push(() => resolve(new Response(JSON.stringify(CART), { status: 200 }))))
        : realFetch(path, options),
    )
    renderApp('/checkout')

    expect(await screen.findByText('Loading your cart…')).toBeInTheDocument()
    expect(screen.queryByText('Your cart is empty.')).not.toBeInTheDocument()

    waiting.forEach((release) => release())
    expect(await screen.findByText('Linen Shirt')).toBeInTheDocument()
    expect(payButton()).toHaveTextContent('Pay $159.30')
  })

  it('tells a staff account that it cannot buy', async () => {
    mockApi({ 'GET /api/me': [200, { ...USER, role: 'PRODUCT_MANAGER' }] })
    renderApp('/checkout')

    expect(await screen.findByText(/Staff accounts cannot place orders/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Card number')).not.toBeInTheDocument()
  })

  it('shows the form errors and sends nothing while the form is not valid', async () => {
    const fetchSpy = mockApi(BASE)
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await user.clear(screen.getByLabelText('Shipping address'))
    await user.type(screen.getByLabelText('Card number'), '4111')
    await user.type(screen.getByLabelText('Expiry date (MM/YY)'), '01/20')
    await user.click(payButton())

    expect(screen.getByText('Shipping address is required')).toBeInTheDocument()
    expect(screen.getByText('Card number must be 13 to 19 digits')).toBeInTheDocument()
    expect(screen.getByText('This card has expired')).toBeInTheDocument()
    expect(screen.getByText('CVV must be 3 or 4 digits')).toBeInTheDocument()
    expect(screen.getByLabelText('Card number')).toHaveAttribute('aria-invalid', 'true')
    expect(requests(fetchSpy, 'POST', '/api/orders')).toHaveLength(0)
  })

  it('asks for a billing address once "same as shipping" is unticked', async () => {
    const fetchSpy = mockApi(SUCCESS)
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await user.click(screen.getByLabelText('Billing address is the same as shipping'))
    await fillCard(user)
    await user.click(payButton())
    expect(screen.getByText('Billing address is required')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Billing address'), 'Kadıköy, Istanbul')
    await user.click(payButton())

    await screen.findByRole('heading', { name: 'Thank you, your order is placed' })
    expect(sentBody(fetchSpy, 'POST', '/api/orders').billingAddress).toBe('Kadıköy, Istanbul')
  })

  // SCRUM-52: the profile's billing address is the default.
  it('fills in a different billing address from the profile and sends it', async () => {
    const fetchSpy = mockApi({ ...SUCCESS, 'GET /api/me': [200, { ...CUSTOMER, billingAddress: 'Kadıköy, Istanbul' }] })
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    expect(screen.getByLabelText('Billing address is the same as shipping')).not.toBeChecked()
    expect(screen.getByLabelText('Billing address')).toHaveValue('Kadıköy, Istanbul')
    await fillCard(user)
    await user.click(payButton())

    await screen.findByRole('heading', { name: 'Thank you, your order is placed' })
    expect(sentBody(fetchSpy, 'POST', '/api/orders')).toMatchObject({
      shippingAddress: 'Istanbul',
      billingAddress: 'Kadıköy, Istanbul',
    })
    expect(requests(fetchSpy, 'PATCH', '/api/me')).toHaveLength(0)
  })

  it('keeps "same as shipping" when the profile billing address is the home address', async () => {
    mockApi({ ...BASE, 'GET /api/me': [200, { ...CUSTOMER, billingAddress: 'Istanbul' }] })
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    expect(screen.getByLabelText('Billing address is the same as shipping')).toBeChecked()
  })

  it('shows the tax ID on the invoice when the customer has one', async () => {
    mockApi({ ...SUCCESS, 'GET /api/orders/42/invoice': [200, { ...INVOICE, customerTaxId: '12345678901' }] })
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await fillCard(user)
    await user.click(payButton())

    const invoice = await screen.findByRole('article', { name: 'Invoice INV-2026-000042' })
    expect(await within(invoice).findByText(/Tax ID: 12345678901/)).toBeInTheDocument()
  })

  it('places the order, empties the cart and shows the invoice (acceptance criterion 1)', async () => {
    const fetchSpy = mockApi(SUCCESS)
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await fillCard(user)
    await user.click(payButton())

    expect(await screen.findByRole('heading', { name: 'Thank you, your order is placed' })).toHaveFocus()
    // Only the card number leaves the browser, as digits; never the expiry date or the CVV.
    expect(sentBody(fetchSpy, 'POST', '/api/orders')).toEqual({
      items: [
        { variantId: 7, quantity: 2 },
        { variantId: 9, quantity: 1 },
      ],
      shippingAddress: 'Istanbul',
      billingAddress: 'Istanbul',
      cardNumber: '4111111111111111',
      taxId: '12345678901',
    })

    const invoice = screen.getByRole('article', { name: 'Invoice INV-2026-000042' })
    expect(within(invoice).getByText(/card ending 1111/)).toBeInTheDocument()
    expect(within(invoice).getByLabelText('Total paid')).toHaveTextContent('$159.30')
    expect(await within(invoice).findByText(/ada@example.com/)).toBeInTheDocument()
    expect(within(invoice).queryByText(/Tax ID/)).not.toBeInTheDocument()

    expect(requests(fetchSpy, 'DELETE', '/api/cart')).toHaveLength(1)
    await vi.waitFor(() => expect(screen.getByRole('link', { name: /Cart \(0\)/ })).toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'View my orders' })).toHaveAttribute('href', '/account/orders')
  })

  it('still confirms the order when the invoice details cannot be loaded', async () => {
    mockApi({ ...SUCCESS, 'GET /api/orders/42/invoice': [500, { status: 500, message: 'Unexpected error' }] })
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await fillCard(user)
    await user.click(payButton())

    expect(await screen.findByText(/The invoice details could not be loaded/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Invoice INV-2026-000042' })).toBeInTheDocument()
    expect(screen.getByText('Denim Jacket')).toBeInTheDocument()
  })

  it('shows the bank reason for a declined card and keeps the cart (acceptance criterion 2)', async () => {
    const fetchSpy = mockApi({
      ...BASE,
      'POST /api/orders': [402, { status: 402, message: 'Insufficient funds', fieldErrors: {} }],
    })
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await fillCard(user, { number: '4000 0000 0000 9995' })
    await user.click(payButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('Payment not completed: Insufficient funds')
    expect(requests(fetchSpy, 'DELETE', '/api/cart')).toHaveLength(0)
    expect(screen.getByText('Linen Shirt')).toBeInTheDocument()
    expect(payButton()).toBeEnabled()
  })

  it('names the product that ran out of stock and links back to the cart (acceptance criterion 2)', async () => {
    const fetchSpy = mockApi({
      ...BASE,
      'POST /api/orders': [409, { status: 409, message: 'Not enough stock for Denim Jacket (L / Blue)', fieldErrors: {} }],
    })
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await fillCard(user)
    await user.click(payButton())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Not enough stock for Denim Jacket (L / Blue)')
    expect(within(alert).getByRole('link', { name: 'Update your cart' })).toHaveAttribute('href', '/cart')
    expect(requests(fetchSpy, 'DELETE', '/api/cart')).toHaveLength(0)
  })

  it('shows the backend field errors next to their fields', async () => {
    mockApi({
      ...BASE,
      'POST /api/orders': [
        400,
        { status: 400, message: 'Validation failed', fieldErrors: { shippingAddress: 'Shipping address must be at most 500 characters' } },
      ],
    })
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await fillCard(user)
    await user.click(payButton())

    expect(await screen.findByText('Shipping address must be at most 500 characters')).toBeInTheDocument()
    expect(screen.getByLabelText('Shipping address')).toHaveAttribute('aria-invalid', 'true')
  })

  it('disables Pay while the payment runs, so the order is sent only once', async () => {
    let answer
    const fetchSpy = mockApi(SUCCESS)
    const realFetch = fetchSpy.getMockImplementation()
    fetchSpy.mockImplementation((path, options) =>
      path === '/api/orders' && options.method === 'POST'
        ? new Promise((resolve) => {
            answer = () => resolve(new Response(JSON.stringify(ORDER), { status: 201 }))
          })
        : realFetch(path, options),
    )
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')
    await fillCard(user)

    await user.click(payButton())
    expect(payButton()).toBeDisabled()
    expect(payButton()).toHaveTextContent('Processing payment…')
    await user.click(payButton())
    expect(requests(fetchSpy, 'POST', '/api/orders')).toHaveLength(1)

    answer()
    expect(await screen.findByRole('heading', { name: 'Thank you, your order is placed' })).toBeInTheDocument()
  })

  describe('invoice PDF', () => {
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

    it('downloads the invoice right from the confirmation', async () => {
      mockApi({ ...SUCCESS, 'GET /api/orders/42/invoice/pdf': [200, '%PDF-1.4'] })
      const user = userEvent.setup()
      renderApp('/checkout')
      await screen.findByText('Linen Shirt')
      await fillCard(user)
      await user.click(payButton())

      await user.click(await screen.findByRole('button', { name: 'Download PDF' }))

      await vi.waitFor(() => expect(saved).toEqual([{ href: 'blob:invoice', fileName: 'INV-2026-000042.pdf' }]))
    })
  })
})

// SCRUM-49 and SCRUM-50 (pre-demo check): the card fields and what happens when Pay is clicked.
describe('CheckoutPage card fields and Pay feedback', () => {
  beforeEach(() => setToken('abc'))

  async function openCheckout(routes = BASE) {
    const fetchSpy = mockApi(routes)
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')
    return { fetchSpy, user }
  }

  it('adds the "/" to the expiry date and lets backspace remove it', async () => {
    const { user } = await openCheckout()
    const expiry = screen.getByLabelText('Expiry date (MM/YY)')

    await user.type(expiry, '1228')
    expect(expiry).toHaveValue('12/28')

    await user.type(expiry, '{Backspace}{Backspace}{Backspace}')
    expect(expiry).toHaveValue('12')
    await user.type(expiry, '{Backspace}')
    expect(expiry).toHaveValue('1')
  })

  it('reads a pasted four-digit year', async () => {
    const { user } = await openCheckout()
    const expiry = screen.getByLabelText('Expiry date (MM/YY)')

    await user.click(expiry)
    await user.paste('12/2030')

    expect(expiry).toHaveValue('12/30')
  })

  it('keeps all four CVV digits when they are pasted together with other characters', async () => {
    const { user } = await openCheckout()
    const cvv = screen.getByLabelText('CVV')

    // A length limit on the field itself would cut "1a2b3c4" to "1a2b" before formatting.
    expect(cvv).not.toHaveAttribute('maxlength')
    await user.click(cvv)
    await user.paste('1a2b3c4')
    expect(cvv).toHaveValue('1234')
  })

  it('scrolls the first marked field to the middle of the screen, clear of the header', async () => {
    const scrolled = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function record(options) {
      scrolled.push([this.getAttribute('autocomplete'), options])
    }
    try {
      const { user } = await openCheckout()
      await user.clear(screen.getByLabelText('Shipping address'))
      await user.click(payButton())

      await vi.waitFor(() =>
        expect(scrolled).toContainEqual(['shipping street-address', { block: 'center', behavior: 'smooth' }]),
      )
      expect(screen.getByLabelText('Shipping address')).toHaveFocus()
    } finally {
      Element.prototype.scrollIntoView = original
    }
  })

  it('takes only digits in the CVV, at most four', async () => {
    const { user } = await openCheckout()
    const cvv = screen.getByLabelText('CVV')

    await user.type(cvv, '1a2b3')
    expect(cvv).toHaveValue('123')
    await user.type(cvv, '45')
    expect(cvv).toHaveValue('1234')
  })

  it('groups the card number in fours while typing', async () => {
    const { user } = await openCheckout()
    const card = screen.getByLabelText('Card number')

    await user.type(card, '4111111111111111')

    expect(card).toHaveValue('4111 1111 1111 1111')
  })

  it('places the order when the expiry date is typed without the "/"', async () => {
    const { fetchSpy, user } = await openCheckout(SUCCESS)

    await fillCard(user, { expiry: '1230' })
    await user.click(payButton())

    expect(await screen.findByRole('heading', { name: 'Thank you, your order is placed' })).toBeInTheDocument()
    expect(requests(fetchSpy, 'POST', '/api/orders')).toHaveLength(1)
  })

  it('says next to Pay what to fix and moves to the first marked field', async () => {
    const { fetchSpy, user } = await openCheckout()

    await user.clear(screen.getByLabelText('Shipping address'))
    await user.type(screen.getByLabelText('Card number'), '4111 1111 1111 1111')
    await user.type(screen.getByLabelText('Expiry date (MM/YY)'), '1230')
    await user.click(payButton())

    expect(screen.getByRole('alert')).toHaveTextContent('Check the highlighted fields: Shipping address and CVV.')
    await vi.waitFor(() => expect(screen.getByLabelText('Shipping address')).toHaveFocus())
    expect(requests(fetchSpy, 'POST', '/api/orders')).toHaveLength(0)
  })

  it('says so when the server cannot be reached, and keeps the cart', async () => {
    const fetchSpy = mockApi(BASE)
    const realFetch = fetchSpy.getMockImplementation()
    fetchSpy.mockImplementation((path, options) =>
      path === '/api/orders' && options.method === 'POST'
        ? Promise.reject(new TypeError('Failed to fetch'))
        : realFetch(path, options),
    )
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    await fillCard(user)
    await user.click(payButton())

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server, so no order was placed.')
    expect(requests(fetchSpy, 'DELETE', '/api/cart')).toHaveLength(0)
    expect(payButton()).toBeEnabled()
  })

  it('shows the confirmation even when the backend sends nanoseconds in the date', async () => {
    const { user } = await openCheckout({
      ...SUCCESS,
      'POST /api/orders': [201, { ...ORDER, createdAt: '2026-12-09T12:00:00.123456789Z' }],
      'GET /api/orders/42/invoice': [200, { ...INVOICE, issuedAt: '2026-12-09T12:00:00.123456789Z' }],
    })

    await fillCard(user)
    await user.click(payButton())

    expect(await screen.findByRole('heading', { name: 'Thank you, your order is placed' })).toBeInTheDocument()
    expect(await screen.findByText(/Issued 9 Dec 2026/)).toBeInTheDocument()
  })

  // SCRUM-59: every invoice needs the customer's tax ID.
  it('fills in the tax ID from the profile', async () => {
    mockApi(SUCCESS)
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    expect(screen.getByLabelText('Tax ID')).toHaveValue('12345678901')
  })

  it('does not pay without a tax ID', async () => {
    const fetchSpy = mockApi({ ...SUCCESS, 'GET /api/me': [200, USER] })
    const user = userEvent.setup()
    renderApp('/checkout')
    await screen.findByText('Linen Shirt')

    expect(screen.getByLabelText('Tax ID')).toHaveValue('')
    await fillCard(user)
    await user.click(payButton())

    expect(await screen.findByText('Tax ID is required')).toBeInTheDocument()
    expect(requests(fetchSpy, 'POST', '/api/orders')).toHaveLength(0)

    await user.type(screen.getByLabelText('Tax ID'), '1234567890')
    await user.click(payButton())
    await screen.findByRole('heading', { name: 'Thank you, your order is placed' })
    expect(sentBody(fetchSpy, 'POST', '/api/orders').taxId).toBe('1234567890')
  })
})
