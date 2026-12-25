import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'PRODUCT_MANAGER' }
const PRODUCTS = 'GET /api/admin/products'
const CATEGORIES = 'GET /api/admin/products/categories'

const TEE = {
  id: 5, name: 'Basic Tee', slug: 'basic-tee', categoryId: 3, categoryName: 'Tops',
  price: 25, finalPrice: 20, active: true, totalStock: 12,
}
const OLD_SHIRT = { ...TEE, id: 6, name: 'Old Shirt', slug: 'old-shirt', price: 30, finalPrice: 30, active: false, totalStock: 0 }
const CATEGORY_ROWS = [
  { id: 1, name: 'Women', slug: 'women', parentId: null, active: true },
  { id: 3, name: 'Tops', slug: 'women-tops', parentId: 1, active: true },
  { id: 4, name: 'Hats', slug: 'hats', parentId: null, active: false },
]

function backend(routes = {}) {
  return mockApi({
    'GET /api/me': [200, MANAGER],
    [PRODUCTS]: [200, [TEE, OLD_SHIRT]],
    [CATEGORIES]: [200, CATEGORY_ROWS],
    ...routes,
  })
}

function open(routes) {
  setToken('abc')
  const fetchSpy = backend(routes)
  renderApp('/admin/products/catalog')
  return fetchSpy
}

/** The JSON body of the last request sent with this method and path. */
function sentBody(fetchSpy, method, path) {
  const call = fetchSpy.mock.calls.filter(([p, o]) => p === path && o.method === method).at(-1)
  return JSON.parse(call[1].body)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('CatalogProductsPage (SCRUM-65)', () => {
  it('lists every product, removed ones marked and without a Remove button', async () => {
    open()

    const tabs = await screen.findByRole('navigation', { name: 'Product management' })
    expect(within(tabs).getByRole('link', { name: 'Products' })).toHaveClass('active')
    const tee = await screen.findByRole('row', { name: 'Basic Tee' })
    expect(within(tee).getByRole('link', { name: 'Basic Tee' })).toHaveAttribute('href', '/product/basic-tee')
    expect(within(tee).getByText('$20.00')).toBeInTheDocument()
    expect(within(tee).getByText('was $25.00')).toBeInTheDocument()
    expect(within(tee).getByText('12')).toBeInTheDocument()
    expect(within(tee).getByText('Active')).toBeInTheDocument()

    const old = screen.getByRole('row', { name: 'Old Shirt' })
    expect(within(old).getByText('Removed')).toBeInTheDocument()
    expect(within(old).queryByRole('button')).not.toBeInTheDocument()
  })

  it('removes a product after the manager confirms', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const fetchSpy = open({ 'DELETE /api/admin/products/5': [204] })

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Basic Tee' }))

    expect(await screen.findByText('"Basic Tee" was removed from the shop.')).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledWith('/api/admin/products/5', expect.objectContaining({ method: 'DELETE' }))
  })

  it('does nothing when the manager cancels the removal', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const fetchSpy = open()

    await userEvent.click(await screen.findByRole('button', { name: 'Remove Basic Tee' }))

    expect(fetchSpy).not.toHaveBeenCalledWith('/api/admin/products/5', expect.anything())
  })

  it('adds a product with two variants, choosing from active categories only', async () => {
    const fetchSpy = open({ 'POST /api/admin/products': [201, { id: 42, slug: 'linen-shirt' }] })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Add product' }))
    const form = screen.getByRole('form', { name: 'Add product' })
    const category = within(form).getByLabelText('Category')
    expect(within(category).getByRole('option', { name: 'Women › Tops' })).toBeInTheDocument()
    expect(within(category).queryByRole('option', { name: 'Hats' })).not.toBeInTheDocument()

    await user.type(within(form).getByLabelText('Name'), 'Linen Shirt')
    await user.selectOptions(category, 'Women › Tops')
    await user.type(within(form).getByLabelText('Price ($)'), '899.90')
    await user.type(within(form).getByLabelText('Description'), 'Light linen shirt')
    await user.type(within(form).getByLabelText('Model'), 'LS-1')
    await user.type(within(form).getByLabelText('Serial number'), 'SN-1001')
    await user.type(within(form).getByLabelText('Warranty status'), '2 years')
    await user.type(within(form).getByLabelText('Distributor'), 'Acme Textiles')

    const first = within(form).getByRole('group', { name: 'Variant 1' })
    await user.type(within(first).getByLabelText('Size'), 'M')
    await user.type(within(first).getByLabelText('Colour'), 'Black')
    await user.clear(within(first).getByLabelText('Stock'))
    await user.type(within(first).getByLabelText('Stock'), '10')
    await user.click(within(form).getByRole('button', { name: 'Add size / colour' }))
    const second = within(form).getByRole('group', { name: 'Variant 2' })
    await user.type(within(second).getByLabelText('Size'), 'L')
    await user.type(within(second).getByLabelText('Colour'), 'Black')

    await user.click(within(form).getByRole('button', { name: 'Add product' }))

    expect(await screen.findByText('"Linen Shirt" was added to the shop.')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Add product' })).not.toBeInTheDocument()
    const body = sentBody(fetchSpy, 'POST', '/api/admin/products')
    expect(body).toMatchObject({ categoryId: 3, name: 'Linen Shirt', serialNumber: 'SN-1001' })
    expect(Number(body.price)).toBe(899.9)
    expect(body.variants).toEqual([
      { size: 'M', color: 'Black', stock: 10 },
      { size: 'L', color: 'Black', stock: 0 },
    ])
  })

  it('shows the backend message under the field it is about', async () => {
    open({
      'POST /api/admin/products': [400, {
        status: 400, message: 'Validation failed',
        fieldErrors: { serialNumber: 'This serial number is already used', 'variants[0].stock': 'Stock cannot be negative' },
      }],
    })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Add product' }))
    const form = screen.getByRole('form', { name: 'Add product' })
    await user.click(within(form).getByRole('button', { name: 'Add product' }))

    expect(await within(form).findByText('This serial number is already used')).toBeInTheDocument()
    expect(within(form).getByText('Stock cannot be negative')).toBeInTheDocument()
    expect(within(form).getByLabelText('Serial number')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('form', { name: 'Add product' })).toBeInTheDocument()
  })
})
