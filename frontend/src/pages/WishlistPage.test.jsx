import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../api/client'
import { USER, mockApi, renderApp } from '../test/renderApp'

const SHIRT = {
  id: 5,
  slug: 'linen-shirt',
  name: 'Linen Shirt',
  price: 50,
  discountedPrice: 40,
  rating: 4.5,
  ratingCount: 2,
  salesCount: 10,
  stock: 9,
  imageUrl: '/shirt.jpg',
}
const BAG = { ...SHIRT, id: 6, slug: 'tote-bag', name: 'Tote Bag', stock: 0 }

const SHIRT_DETAIL = {
  ...SHIRT,
  images: ['/shirt.jpg'],
  description: 'A shirt.',
  variants: [{ id: 51, size: 'M', color: 'White', stock: 9 }],
}

const LIST = 'GET /api/products?page=0&size=12'
// The whole app renders here, which can take over a second when all test files run at once.
const SLOW = { timeout: 5000 }
const heart = (name) => screen.findByRole('button', { name: `Save ${name} to wishlist` }, SLOW)
const calls = (fetchMock, method) =>
  fetchMock.mock.calls.filter(([path, options]) => path.startsWith('/api/wishlist') && options.method === method)

function loggedInAs(role, routes = {}) {
  setToken('token')
  return mockApi({ 'GET /api/me': [200, { ...USER, role }], [LIST]: [200, { content: [SHIRT, BAG], totalPages: 1 }], ...routes })
}

describe('Wishlist', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.restoreAllMocks())

  it('fills the hearts of the products that are already saved', async () => {
    loggedInAs('CUSTOMER', { 'GET /api/wishlist': [200, [SHIRT]] })
    renderApp('/products')

    const saved = await heart('Linen Shirt')
    await waitFor(() => expect(saved).toHaveAttribute('aria-pressed', 'true'))
    expect(await heart('Tote Bag')).toHaveAttribute('aria-pressed', 'false')
  })

  it('saves and removes a product with the heart on its card', async () => {
    const fetchMock = loggedInAs('CUSTOMER', {
      'PUT /api/wishlist/5': [204],
      'DELETE /api/wishlist/5': [204],
    })
    const user = userEvent.setup()
    renderApp('/products')
    const button = await heart('Linen Shirt')
    await waitFor(() => expect(button).toBeEnabled())

    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(calls(fetchMock, 'PUT').map(([path]) => path)).toEqual(['/api/wishlist/5'])

    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(calls(fetchMock, 'DELETE').map(([path]) => path)).toEqual(['/api/wishlist/5'])
  })

  it('saves an out-of-stock product from the product page', async () => {
    const fetchMock = loggedInAs('CUSTOMER', {
      'GET /api/products/linen-shirt': [200, { ...SHIRT_DETAIL, variants: [{ ...SHIRT_DETAIL.variants[0], stock: 0 }] }],
      'GET /api/products/5/reviews?page=0&size=5': [200, { content: [], totalPages: 0 }],
      'PUT /api/wishlist/5': [204],
    })
    const user = userEvent.setup()
    renderApp('/product/linen-shirt')
    const button = await heart('Linen Shirt')
    await waitFor(() => expect(button).toBeEnabled())

    await user.click(button)

    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(calls(fetchMock, 'PUT')).toHaveLength(1)
  })

  it('empties the heart again and says so when the change is refused', async () => {
    loggedInAs('CUSTOMER', { 'PUT /api/wishlist/5': [500, { message: 'Something went wrong' }] })
    const user = userEvent.setup()
    renderApp('/products')
    const button = await heart('Linen Shirt')
    await waitFor(() => expect(button).toBeEnabled())

    await user.click(button)

    expect(await screen.findByText('Wishlist not updated. Try again.')).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  it('sends a guest to the login page and back', async () => {
    const fetchMock = mockApi({
      [LIST]: [200, { content: [SHIRT], totalPages: 1 }],
      'POST /api/auth/login': [200, { token: 'token', user: USER }],
    })
    const user = userEvent.setup()
    renderApp('/products')

    await user.click(await heart('Linen Shirt'))
    expect(await screen.findByRole('heading', { name: 'Log in' }, SLOW)).toBeInTheDocument()
    expect(calls(fetchMock, 'PUT')).toHaveLength(0)

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'some-password')
    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Products' })).toBeInTheDocument()
  })

  it('shows staff no heart, no link and no wishlist page', async () => {
    const fetchMock = loggedInAs('PRODUCT_MANAGER')
    renderApp('/products')

    expect(await screen.findByText('Linen Shirt', {}, SLOW)).toBeInTheDocument()
    await screen.findByRole('link', { name: 'My profile' }, SLOW)
    expect(screen.queryByRole('button', { name: /to wishlist/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Wishlist' })).not.toBeInTheDocument()
    expect(calls(fetchMock, 'GET')).toHaveLength(0)
  })

  it('lists the saved products, and one leaves when its heart is cleared', async () => {
    loggedInAs('CUSTOMER', { 'GET /api/wishlist': [200, [BAG, SHIRT]], 'DELETE /api/wishlist/6': [204] })
    const user = userEvent.setup()
    renderApp('/account/wishlist')

    const button = await heart('Tote Bag')
    const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names).toEqual(['Tote Bag', 'Linen Shirt'])

    await user.click(button)

    expect(screen.queryByText('Tote Bag')).not.toBeInTheDocument()
    expect(screen.getByText('Linen Shirt')).toBeInTheDocument()
  })

  it('opens from the account menu and says when nothing is saved', async () => {
    loggedInAs('CUSTOMER')
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('link', { name: 'Wishlist' }, SLOW))

    expect(await screen.findByText(/Your wishlist is empty/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse products' })).toHaveAttribute('href', '/products')
  })

  it('says so when the wishlist cannot be loaded', async () => {
    loggedInAs('CUSTOMER', { 'GET /api/wishlist': [500, { message: 'Something went wrong' }] })
    renderApp('/account/wishlist')

    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('Could not load your wishlist: Something went wrong')
  })

  it('asks a guest to log in first', async () => {
    mockApi()
    renderApp('/account/wishlist')

    expect(await screen.findByRole('heading', { name: 'Log in' }, SLOW)).toBeInTheDocument()
  })
})
