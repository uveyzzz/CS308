import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'PRODUCT_MANAGER' }
const OPEN = 'GET /api/admin/products/deliveries?completed=false&page=0&size=20'
const DELIVERED = 'GET /api/admin/products/deliveries?completed=true&page=0&size=20'
const STATUS = '/api/admin/products/orders/5/status'

// One line of order #5: two black tees for customer 7.
const TEE = {
  deliveryId: 10, orderId: 5, customerId: 7, productId: 3, productName: 'Basic Tee', variantLabel: 'M / Black',
  quantity: 2, totalPrice: 50, deliveryAddress: 'Tuzla, Istanbul', status: 'PROCESSING', completed: false,
  orderedAt: '2026-12-01T12:00:00Z',
}

function pageOf(rows, totalPages = 1) {
  return { content: rows, page: 0, size: 20, totalElements: rows.length, totalPages }
}

/** Logs in as a product manager and opens the Deliveries tab. Returns the fetch spy. */
function openAsManager(routes) {
  setToken('abc')
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], ...routes })
  renderApp('/admin/products/deliveries')
  return fetchSpy
}

/** From here on the backend answers with these routes instead. */
function backendNowAnswers(routes) {
  return mockApi({ 'GET /api/me': [200, MANAGER], ...routes })
}

/** The table row of an order: one row per order, with all its products. */
function rowOf(orderId) {
  return screen.findByRole('row', { name: `Order #${orderId}` })
}

describe('DeliveryListPage (SCRUM-40)', () => {
  it('opens on the deliveries that are not delivered yet, with every field of the list', async () => {
    openAsManager({ [OPEN]: [200, pageOf([TEE])] })

    expect(await screen.findByRole('link', { name: 'Deliveries' })).toHaveClass('active')

    const row = await rowOf(5)
    expect(within(row).getByText('#5')).toBeInTheDocument()
    expect(within(row).getByText('7')).toBeInTheDocument()
    expect(within(row).getByText('Basic Tee × 2')).toBeInTheDocument()
    expect(within(row).getByText('M / Black · Product ID 3 · Delivery #10 · $50.00')).toBeInTheDocument()
    expect(within(row).getByText('2')).toBeInTheDocument()
    expect(within(row).getByText('$50.00')).toBeInTheDocument()
    expect(within(row).getByText('Tuzla, Istanbul')).toBeInTheDocument()
    expect(within(row).getByText('Processing')).toBeInTheDocument()
    expect(within(row).getByText('No')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Not delivered yet' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('moves an order to the next status and loads the list again', async () => {
    openAsManager({ [OPEN]: [200, pageOf([TEE])] })
    const row = await rowOf(5)

    const fetchSpy = backendNowAnswers({
      [`PATCH ${STATUS}`]: [200, { id: 5, status: 'IN_TRANSIT', deliveredAt: null }],
      [OPEN]: [200, pageOf([{ ...TEE, status: 'IN_TRANSIT' }])],
    })
    await userEvent.click(within(row).getByRole('button', { name: 'Mark in transit: order #5' }))

    expect(await screen.findByText('Order #5 is now in transit.')).toBeInTheDocument()
    expect(await within(row).findByText('In transit')).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Mark delivered: order #5' })).toBeEnabled()
    const patch = fetchSpy.mock.calls.find(([path, init]) => path === STATUS && init.method === 'PATCH')
    expect(JSON.parse(patch[1].body)).toEqual({ status: 'IN_TRANSIT' })
  })

  it('shows why the backend refused a change', async () => {
    openAsManager({ [OPEN]: [200, pageOf([{ ...TEE, status: 'IN_TRANSIT' }])] })
    const row = await rowOf(5)

    backendNowAnswers({
      [`PATCH ${STATUS}`]: [409, { status: 409, message: 'This order was cancelled' }],
      [OPEN]: [200, pageOf([])],
    })
    await userEvent.click(within(row).getByRole('button', { name: 'Mark delivered: order #5' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Order #5 could not be updated: This order was cancelled')
    expect(await screen.findByText('No deliveries to show.')).toBeInTheDocument()
  })

  it('shows delivered orders as completed, with no button', async () => {
    openAsManager({
      [OPEN]: [200, pageOf([TEE])],
      [DELIVERED]: [200, pageOf([{ ...TEE, deliveryId: 11, status: 'DELIVERED', completed: true }])],
    })
    await rowOf(5)

    await userEvent.click(screen.getByRole('button', { name: 'Delivered' }))

    const row = await screen.findByText(/Delivery #11/).then((cell) => cell.closest('tr'))
    expect(within(row).getByText('Yes')).toBeInTheDocument()
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByText(/Delivery #10/)).not.toBeInTheDocument()
  })

  it('pages through a long list', async () => {
    openAsManager({
      [OPEN]: [200, pageOf([TEE], 2)],
      'GET /api/admin/products/deliveries?completed=false&page=1&size=20': [200, pageOf([{ ...TEE, deliveryId: 12 }], 2)],
    })
    await rowOf(5)

    await userEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByText(/Delivery #12/)).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
  })

  // TA feedback on the progress demo: one order with two products is one row with one button.
  it('shows an order with several products as one row with one button', async () => {
    const SOCKS = { ...TEE, deliveryId: 11, productId: 4, productName: 'Wool Socks', variantLabel: 'One size / Grey', quantity: 1, totalPrice: 12.5 }
    const OTHER = { ...TEE, deliveryId: 12, orderId: 6, customerId: 8 }
    openAsManager({ [OPEN]: [200, pageOf([TEE, SOCKS, OTHER])] })

    const row = await rowOf(5)
    expect(within(row).getByText('Basic Tee × 2')).toBeInTheDocument()
    expect(within(row).getByText('Wool Socks × 1')).toBeInTheDocument()
    expect(within(row).getByText('3')).toBeInTheDocument()
    expect(within(row).getByText('$62.50')).toBeInTheDocument()
    expect(within(row).getAllByRole('button')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /Mark in transit/ })).toHaveLength(2)
    expect(await rowOf(6)).toBeInTheDocument()
  })
})
