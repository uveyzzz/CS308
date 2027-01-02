import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'PRODUCT_MANAGER' }
const STOCK = 'GET /api/admin/products/stock'
const CHANGE = '/api/admin/products/variants/7/stock'

const row = (variantId, size, color, stock, extra = {}) => ({
  productId: 5,
  productName: 'Basic Tee',
  productActive: true,
  variantId,
  size,
  color,
  sku: `P5-${size}-${color.toUpperCase()}`,
  stock,
  ...extra,
})

const ROWS = [
  row(7, 'M', 'Black', 3),
  row(8, 'L', 'Black', 0),
  row(9, 'S', 'White', 40),
  { ...row(10, 'M', 'Blue', 2), productId: 6, productName: 'Old Shirt', productActive: false, sku: 'P6-M-BLUE' },
]

function open(routes = {}) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], [STOCK]: [200, ROWS], ...routes })
  renderApp('/admin/products/stock')
  return fetchSpy
}

/** The JSON body of the last PATCH sent to the path. */
function sentBody(fetchSpy, path) {
  const call = fetchSpy.mock.calls.filter(([p, o]) => p === path && o.method === 'PATCH').at(-1)
  return JSON.parse(call[1].body)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('StockPage (SCRUM-70)', () => {
  it('lists every size and colour with its stock and highlights low and empty ones', async () => {
    open()

    const low = await screen.findByRole('row', { name: 'Basic Tee M / Black' })
    const tabs = screen.getByRole('navigation', { name: 'Product management' })
    expect(within(tabs).getByRole('link', { name: 'Stock' })).toHaveClass('active')
    expect(within(low).getByText('P5-M-BLACK')).toBeInTheDocument()
    expect(within(low).getByText('Low')).toBeInTheDocument()
    expect(low).toHaveClass('stock-low')
    expect(within(screen.getByRole('row', { name: 'Basic Tee L / Black' })).getByText('Out of stock')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: 'Basic Tee S / White' })).queryByText('Low')).not.toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: 'Old Shirt M / Blue' })).getByText('Removed from the shop')).toBeInTheDocument()
    // Removed products do not count in the summary.
    expect(screen.getByText('1 out of stock, 1 low on stock.')).toBeInTheDocument()
  })

  it('sets a new stock and sends the value it showed', async () => {
    const fetchSpy = open({ [`PATCH ${CHANGE}`]: [200, { variantId: 7, stock: 20 }] })
    const user = userEvent.setup()

    const input = await screen.findByLabelText('New stock of Basic Tee M / Black')
    const save = screen.getByRole('button', { name: 'Save stock of Basic Tee M / Black' })
    expect(save).toBeDisabled()
    await user.clear(input)
    await user.type(input, '20')
    await user.click(save)

    expect(await screen.findByText('Basic Tee M / Black: stock is now 20.')).toBeInTheDocument()
    expect(sentBody(fetchSpy, CHANGE)).toEqual({ stock: 20, expectedStock: 3 })
    const updated = screen.getByRole('row', { name: 'Basic Tee M / Black' })
    expect(updated).not.toHaveClass('stock-low')
    expect(within(updated).queryByText('Low')).not.toBeInTheDocument()
  })

  it('does not send a negative or broken number', async () => {
    const fetchSpy = open()
    const user = userEvent.setup()

    const input = await screen.findByLabelText('New stock of Basic Tee M / Black')
    await user.clear(input)
    await user.type(input, '-4')
    await user.click(screen.getByRole('button', { name: 'Save stock of Basic Tee M / Black' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a whole number from 0 to 100000')
    expect(fetchSpy.mock.calls.some(([p]) => p === CHANGE)).toBe(false)
  })

  it('shows the real stock again when an order changed it meanwhile', async () => {
    const fetchSpy = open({
      [`PATCH ${CHANGE}`]: [409, { status: 409, message: 'The stock changed to 2 while you were editing' }],
    })
    const user = userEvent.setup()

    const input = await screen.findByLabelText('New stock of Basic Tee M / Black')
    // A customer bought one after the page loaded: the next list has 2 left.
    const before = fetchSpy.getMockImplementation()
    fetchSpy.mockImplementation(async (path, options) =>
      path === '/api/admin/products/stock'
        ? new Response(JSON.stringify([{ ...ROWS[0], stock: 2 }, ...ROWS.slice(1)]), { status: 200 })
        : before(path, options),
    )
    await user.clear(input)
    await user.type(input, '20')
    await user.click(screen.getByRole('button', { name: 'Save stock of Basic Tee M / Black' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Basic Tee M / Black: The stock changed to 2')
    const changed = screen.getByRole('row', { name: 'Basic Tee M / Black' })
    expect(await within(changed).findByText('2')).toBeInTheDocument()
    // What the manager typed is kept, so saving again is one click.
    expect(screen.getByLabelText('New stock of Basic Tee M / Black')).toHaveValue('20')
    expect(fetchSpy.mock.calls.filter(([p]) => p === '/api/admin/products/stock')).toHaveLength(2)
  })

  it('filters by name and by low stock', async () => {
    open()
    const user = userEvent.setup()

    await screen.findByRole('row', { name: 'Basic Tee M / Black' })
    await user.click(screen.getByLabelText('Only low stock'))
    expect(screen.queryByRole('row', { name: 'Basic Tee S / White' })).not.toBeInTheDocument()
    expect(screen.getByRole('row', { name: 'Basic Tee L / Black' })).toBeInTheDocument()

    await user.click(screen.getByLabelText('Only low stock'))
    await user.type(screen.getByPlaceholderText('Search by product or SKU'), 'old')
    expect(screen.getByRole('row', { name: 'Old Shirt M / Blue' })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: 'Basic Tee M / Black' })).not.toBeInTheDocument()
  })
})
