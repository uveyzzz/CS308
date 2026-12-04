import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { setToken } from '../../api/client'
import { USER, mockApi, renderApp } from '../../test/renderApp'

const QUEUE = 'GET /api/admin/products/reviews?page=0&size=20'

const comment = (id, over = {}) => ({
  id,
  productId: 3,
  productName: 'Basic Tee',
  productSlug: 'basic-tee',
  rating: 4,
  comment: `Comment ${id}`,
  commentStatus: 'PENDING',
  authorFullName: 'Ada Lovelace',
  createdAt: '2026-11-30T10:00:00Z',
  ...over,
})

const page = (content, totalPages = 1) => [200, { content, totalPages }]

/** Logs in as a product manager and mocks the backend with the given routes. */
function asProductManager(routes) {
  setToken('abc')
  return mockApi({ 'GET /api/me': [200, { ...USER, role: 'PRODUCT_MANAGER' }], ...routes })
}

/** The PATCH requests the page sent, with their parsed bodies. */
function patches(fetchSpy) {
  return fetchSpy.mock.calls
    .filter(([, options]) => options.method === 'PATCH')
    .map(([path, options]) => ({ path, body: JSON.parse(options.body) }))
}

describe('ReviewModerationPage', () => {
  it('opens on the comments tab of product management', async () => {
    asProductManager({ [QUEUE]: page([comment(1)]) })
    renderApp('/admin/products')

    // /admin/products sends the manager on to the comments tab.
    await screen.findByText('Comment 1')
    expect(screen.getByRole('heading', { name: 'Product management' })).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Product management' })
    expect(within(tabs).getByRole('link', { name: 'Comments' })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs).getByRole('link', { name: 'Deliveries' })).toBeInTheDocument()
  })

  it('lists each pending comment with its product, rating and author', async () => {
    asProductManager({ [QUEUE]: page([comment(1, { rating: 2, comment: 'Shrank after one wash' })]) })
    renderApp('/admin/products/comments')

    const item = await screen.findByRole('article', { name: 'Comment on Basic Tee' })
    expect(within(item).getByRole('link', { name: 'Basic Tee' })).toHaveAttribute('href', '/product/basic-tee')
    expect(within(item).getByRole('img', { name: '2 out of 5 stars' })).toBeInTheDocument()
    expect(within(item).getByText('Shrank after one wash')).toBeInTheDocument()
    expect(within(item).getByText(/Ada Lovelace/)).toBeInTheDocument()
  })

  it('approves a comment and takes it off the list', async () => {
    const fetchSpy = asProductManager({
      [QUEUE]: page([comment(1), comment(2)]),
      'PATCH /api/admin/products/reviews/1': [200, { id: 1, commentStatus: 'APPROVED' }],
    })
    renderApp('/admin/products/comments')

    const first = await screen.findByText('Comment 1')
    await userEvent.click(within(first.closest('article')).getByRole('button', { name: 'Approve' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Comment approved.')
    expect(screen.queryByText('Comment 1')).not.toBeInTheDocument()
    expect(screen.getByText('Comment 2')).toBeInTheDocument()
    expect(patches(fetchSpy)).toEqual([{ path: '/api/admin/products/reviews/1', body: { decision: 'APPROVED' } }])
  })

  it('rejects a comment', async () => {
    const fetchSpy = asProductManager({
      [QUEUE]: page([comment(1)]),
      'PATCH /api/admin/products/reviews/1': [200, { id: 1, commentStatus: 'REJECTED' }],
    })
    renderApp('/admin/products/comments')

    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Comment rejected.')
    expect(patches(fetchSpy)[0].body).toEqual({ decision: 'REJECTED' })
    expect(screen.getByText('No comments waiting for approval.')).toBeInTheDocument()
  })

  it('refreshes the list when another manager decided first', async () => {
    const fetchSpy = asProductManager({
      [QUEUE]: page([comment(1)]),
      'PATCH /api/admin/products/reviews/1': [409, { status: 409, message: 'This comment has already been approved' }],
    })
    renderApp('/admin/products/comments')

    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Another product manager already decided on this comment')
    const queueLoads = fetchSpy.mock.calls.filter(([path]) => path.startsWith('/api/admin/products/reviews?'))
    expect(queueLoads).toHaveLength(2)
  })

  it('shows an empty state when nothing is waiting', async () => {
    asProductManager({ [QUEUE]: page([], 0) })
    renderApp('/admin/products/comments')

    expect(await screen.findByText('No comments waiting for approval.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('says so when the comments cannot be loaded', async () => {
    asProductManager({ [QUEUE]: [500, { status: 500, message: 'Server error' }] })
    renderApp('/admin/products/comments')

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the comments: Server error')
  })

  it('moves to the next page of comments', async () => {
    asProductManager({
      [QUEUE]: page([comment(1)], 2),
      'GET /api/admin/products/reviews?page=1&size=20': page([comment(21)], 2),
    })
    renderApp('/admin/products/comments')

    await screen.findByText('Comment 1')
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByText('Comment 21')).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
  })

  it('does not open for a customer', async () => {
    setToken('abc')
    mockApi({ 'GET /api/me': [200, USER] })
    renderApp('/admin/products/comments')

    expect(await screen.findByRole('heading', { name: 'Welcome' })).toBeInTheDocument()
  })
})
