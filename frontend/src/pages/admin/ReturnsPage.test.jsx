import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const MANAGER = { ...USER, role: 'SALES_MANAGER' }
const OPEN = 'GET /api/admin/sales/returns?page=0&size=20&open=true'
const STEP = 'PATCH /api/admin/sales/returns/3'

const REQUESTED = {
  returnId: 3,
  orderId: 42,
  customerName: 'Ali Veli',
  customerEmail: 'ali@test.com',
  productName: 'Basic Tee',
  variantLabel: 'M / Black',
  quantity: 2,
  refundAmount: 160,
  reason: 'Too small',
  status: 'REQUESTED',
  orderedAt: '2026-12-10T12:00:00Z',
  requestedAt: '2026-12-26T12:00:00Z',
  refundedAt: null,
}

function pageOf(...rows) {
  return [200, { content: rows, page: 0, size: 20, totalElements: rows.length, totalPages: 1 }]
}

function open(routes) {
  const fetchSpy = mockApi({ 'GET /api/me': [200, MANAGER], ...routes })
  renderApp('/admin/sales/returns')
  return fetchSpy
}

function sentStatuses(fetchSpy) {
  return fetchSpy.mock.calls.filter(([, o]) => o.method === 'PATCH').map(([, o]) => JSON.parse(o.body).status)
}

describe('ReturnsPage (SCRUM-66)', () => {
  beforeEach(() => setToken('abc'))

  it('shows who returns what, why and for how much', async () => {
    open({ [OPEN]: pageOf(REQUESTED) })

    const row = await screen.findByRole('row', { name: 'Return #3' })
    for (const text of ['#42', 'Ali Veli', 'Basic Tee × 2', 'M / Black', 'Too small', '$160.00', 'Requested']) {
      expect(within(row).getByText(text)).toBeInTheDocument()
    }
    expect(screen.getByRole('link', { name: 'Returns' })).toHaveClass('active')
  })

  it('offers approve and reject first, but no refund yet', async () => {
    const fetchSpy = open({ [OPEN]: pageOf(REQUESTED), [STEP]: [200, {}] })
    const user = userEvent.setup()

    await screen.findByRole('row', { name: 'Return #3' })
    expect(screen.getByRole('button', { name: 'Reject: return #3' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /refund: return/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve: return #3' }))

    expect(await screen.findByText('Return #3 was approved.')).toBeInTheDocument()
    expect(sentStatuses(fetchSpy)).toEqual(['APPROVED'])
  })

  it('refunds an approved return when the product is back', async () => {
    const fetchSpy = open({ [OPEN]: pageOf({ ...REQUESTED, status: 'APPROVED' }), [STEP]: [200, {}] })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Product received, refund: return #3' }))

    expect(await screen.findByText('Return #3 was refunded: $160.00.')).toBeInTheDocument()
    expect(sentStatuses(fetchSpy)).toEqual(['REFUNDED'])
  })

  it('says why when another manager was faster', async () => {
    open({ [OPEN]: pageOf(REQUESTED), [STEP]: [409, { status: 409, message: 'This return is rejected' }] })
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Approve: return #3' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This return is rejected')
  })

  it('shows finished returns without buttons', async () => {
    open({
      [OPEN]: pageOf(),
      'GET /api/admin/sales/returns?page=0&size=20&open=false': pageOf({ ...REQUESTED, status: 'REFUNDED' }),
    })
    const user = userEvent.setup()

    expect(await screen.findByText('No returns to show.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Finished' }))

    const row = await screen.findByRole('row', { name: 'Return #3' })
    expect(within(row).queryByRole('button')).not.toBeInTheDocument()
  })

  it('is closed to other roles', async () => {
    mockApi({ 'GET /api/me': [200, { ...USER, role: 'CUSTOMER' }] })
    renderApp('/admin/sales/returns')

    expect(await screen.findByRole('link', { name: 'My orders' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sales management' })).not.toBeInTheDocument()
  })
})
