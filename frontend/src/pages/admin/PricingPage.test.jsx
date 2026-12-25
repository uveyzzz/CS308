import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'SALES_MANAGER' }
const LIST = 'GET /api/admin/sales/products'
const DISCOUNT = 'POST /api/admin/sales/products/discount'

const SHIRT = {
  id: 7,
  name: 'Linen Shirt',
  slug: 'linen-shirt',
  categoryName: 'Tops',
  price: 100,
  discountRate: 0,
  finalPrice: 100,
  totalStock: 12,
  imageUrl: '/img/linen-shirt.jpg',
}
const JEANS = { ...SHIRT, id: 9, name: 'Straight Jeans', slug: 'straight-jeans', categoryName: 'Bottoms', price: 60, finalPrice: 60 }

/** Logs in as a sales manager and opens the prices tab. Returns the fetch spy. */
function openPrices(routes = {}) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], [LIST]: [200, [SHIRT, JEANS]], ...routes })
  renderApp('/admin/sales/prices')
  return fetchSpy
}

/** The JSON body of the last request to a route, e.g. 'POST /api/admin/sales/products/discount'. */
function lastBody(fetchSpy, route) {
  const call = fetchSpy.mock.calls.filter(([path, init]) => `${init.method} ${path}` === route).at(-1)
  return JSON.parse(call[1].body)
}

const row = (name) => screen.getByRole('row', { name: new RegExp(name) })

describe('PricingPage (SCRUM-62)', () => {
  it('lists every product with its price, discount and what customers pay', async () => {
    openPrices({ [LIST]: [200, [{ ...SHIRT, discountRate: 20, finalPrice: 80 }]] })

    const shirt = await screen.findByRole('row', { name: /Linen Shirt/ })
    expect(screen.getByRole('link', { name: 'Prices' })).toHaveAttribute('aria-current', 'page')
    expect(within(shirt).getByText('Tops')).toBeInTheDocument()
    expect(within(shirt).getByLabelText('Price of Linen Shirt')).toHaveValue('100.00')
    expect(within(shirt).getByText('20%')).toBeInTheDocument()
    expect(within(shirt).getByText('$80.00')).toBeInTheDocument()
    expect(within(shirt).getByText('$100.00')).toBeInTheDocument()
  })

  it('saves a new price and shows the recalculated row', async () => {
    const user = userEvent.setup()
    const fetchSpy = openPrices({
      'PATCH /api/admin/sales/products/7/price': [200, { ...SHIRT, price: 120, finalPrice: 120 }],
    })
    const input = await screen.findByLabelText('Price of Linen Shirt')
    const save = screen.getByRole('button', { name: 'Save price of Linen Shirt' })
    expect(save).toBeDisabled()

    await user.clear(input)
    await user.type(input, '120')
    await user.click(save)

    expect(await screen.findByRole('status')).toHaveTextContent('Linen Shirt now costs $120.00.')
    expect(lastBody(fetchSpy, 'PATCH /api/admin/sales/products/7/price')).toEqual({ price: 120 })
    expect(within(row('Linen Shirt')).getByText('$120.00')).toBeInTheDocument()
  })

  it('does not send a price of 0 or one with more than 2 decimals', async () => {
    const user = userEvent.setup()
    const fetchSpy = openPrices()
    const input = await screen.findByLabelText('Price of Linen Shirt')

    await user.clear(input)
    await user.type(input, '0')
    await user.click(screen.getByRole('button', { name: 'Save price of Linen Shirt' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a price above 0')
    expect(fetchSpy.mock.calls.some(([, init]) => init.method === 'PATCH')).toBe(false)
  })

  it('gives the selected products the same discount', async () => {
    const user = userEvent.setup()
    const fetchSpy = openPrices({
      [DISCOUNT]: [
        200,
        [
          { ...SHIRT, discountRate: 25, finalPrice: 75 },
          { ...JEANS, discountRate: 25, finalPrice: 45 },
        ],
      ],
    })
    const apply = await screen.findByRole('button', { name: 'Apply to 0 selected' })
    expect(apply).toBeDisabled()

    await user.click(screen.getByRole('checkbox', { name: 'Select Linen Shirt' }))
    await user.click(screen.getByRole('checkbox', { name: 'Select Straight Jeans' }))
    await user.type(screen.getByLabelText('Discount (%)'), '25')
    await user.click(screen.getByRole('button', { name: 'Apply to 2 selected' }))

    expect(await screen.findByRole('status')).toHaveTextContent('25% discount applied to 2 products.')
    expect(lastBody(fetchSpy, DISCOUNT)).toEqual({ productIds: [7, 9], discountRate: 25 })
    expect(within(row('Linen Shirt')).getByText('$75.00')).toBeInTheDocument()
    expect(within(row('Straight Jeans')).getByText('$45.00')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Select Linen Shirt' })).not.toBeChecked()
  })

  it('removes the discount from the selected products', async () => {
    const user = userEvent.setup()
    const fetchSpy = openPrices({
      [LIST]: [200, [{ ...SHIRT, discountRate: 20, finalPrice: 80 }]],
      [DISCOUNT]: [200, [SHIRT]],
    })

    await user.click(await screen.findByRole('checkbox', { name: 'Select Linen Shirt' }))
    await user.click(screen.getByRole('button', { name: 'Remove discount' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Discount removed from 1 product.')
    expect(lastBody(fetchSpy, DISCOUNT)).toEqual({ productIds: [7], discountRate: 0 })
  })

  it('asks for a rate between 0 and 100 before sending a discount', async () => {
    const user = userEvent.setup()
    const fetchSpy = openPrices()

    await user.click(await screen.findByRole('checkbox', { name: 'Select Linen Shirt' }))
    await user.type(screen.getByLabelText('Discount (%)'), '100')
    await user.click(screen.getByRole('button', { name: 'Apply to 1 selected' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a rate above 0 and below 100')
    expect(fetchSpy.mock.calls.some(([path]) => path.endsWith('/discount'))).toBe(false)
  })

  it('selects every product the search shows', async () => {
    const user = userEvent.setup()
    openPrices()

    await user.type(await screen.findByPlaceholderText('Search by name or category'), 'bottoms')
    expect(screen.queryByText('Linen Shirt')).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Select all shown products' }))

    expect(screen.getByRole('button', { name: 'Apply to 1 selected' })).toBeEnabled()
  })

  it('shows the server message when a product was removed meanwhile', async () => {
    const user = userEvent.setup()
    openPrices({ [DISCOUNT]: [404, { status: 404, message: 'Product 7 not found' }] })

    await user.click(await screen.findByRole('checkbox', { name: 'Select Linen Shirt' }))
    await user.type(screen.getByLabelText('Discount (%)'), '10')
    await user.click(screen.getByRole('button', { name: 'Apply to 1 selected' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Product 7 not found')
  })

  it('is only for sales managers', async () => {
    setToken('abc')
    mockApi({ 'GET /api/me': [200, USER] })
    renderApp('/admin/sales/prices')

    expect(await screen.findByRole('heading', { name: 'Welcome' })).toBeInTheDocument()
    expect(screen.queryByText('Linen Shirt')).not.toBeInTheDocument()
  })
})
