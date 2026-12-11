import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { setToken } from '../api/client'
import { USER, mockApi, renderApp } from '../test/renderApp'

const PRODUCT = { id: 7, slug: 'oud-amber', name: 'Oud & Amber', price: 120, images: [], description: 'Warm.', variants: [], rating: 4, ratingCount: 1 }
const ADA = { id: 1, rating: 4, comment: 'Nice.', authorName: 'Bob K.', createdAt: '2026-11-30T12:00:00Z' }
const REVIEWS = 'GET /api/products/7/reviews?page=0&size=5'
const POST = 'POST /api/products/7/reviews'
const SAVED = { id: 9, productId: 7, rating: 5, comment: 'Great', commentStatus: 'PENDING', createdAt: '2026-12-04T10:00:00Z' }

function open(user, routes = {}) {
  if (user) setToken('abc')
  const fetchMock = mockApi({
    'GET /api/products/oud-amber': [200, PRODUCT],
    [REVIEWS]: [200, { content: [ADA], totalPages: 1 }],
    ...(user ? { 'GET /api/me': [200, user] } : {}),
    ...routes,
  })
  renderApp('/product/oud-amber')
  return fetchMock
}

const postBody = (fetchMock) => JSON.parse(fetchMock.mock.calls.find(([, o]) => o.method === 'POST')[1].body)

describe('review form (SCRUM-42)', () => {
  it('asks guests to log in and shows no form', async () => {
    open(null)
    expect(await screen.findByRole('link', { name: 'Log in to review' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('button', { name: 'Submit review' })).not.toBeInTheDocument()
  })

  it('shows nothing to staff', async () => {
    open({ ...USER, role: 'PRODUCT_MANAGER' })
    await screen.findByText('Nice.')
    expect(screen.queryByRole('button', { name: 'Submit review' })).not.toBeInTheDocument()
    expect(screen.queryByText('Log in to review')).not.toBeInTheDocument()
  })

  it('needs a rating before it calls the API', async () => {
    const fetchMock = open(USER)
    await userEvent.click(await screen.findByRole('button', { name: 'Submit review' }))
    expect(screen.getByText('Please choose a rating from 1 to 5 stars')).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([, o]) => o.method === 'POST')).toBe(false)
  })

  it('201 with a comment: thanks, approval note, rating and average update', async () => {
    const fetchMock = open(USER, { [POST]: [201, SAVED] })
    await userEvent.click(await screen.findByRole('radio', { name: '5 stars' }))
    await userEvent.type(screen.getByLabelText('Comment (optional)'), 'Great')
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }))

    expect(await screen.findByText('Thank you! Your comment will be visible after review and approval.')).toBeInTheDocument()
    expect(postBody(fetchMock)).toEqual({ rating: 5, comment: 'Great' })
    expect(screen.queryByRole('button', { name: 'Submit review' })).not.toBeInTheDocument()
    expect(screen.getByText('2 ratings')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Average rating 4.5 out of 5' })).toBeInTheDocument()
    expect(screen.getByText('Ada L.')).toBeInTheDocument()
    expect(screen.getByText('Great')).toBeInTheDocument()
    expect(screen.getByText('Pending approval')).toBeInTheDocument()
  })

  it('201 without a comment: plain thanks and no comment sent', async () => {
    const fetchMock = open(USER, { [POST]: [201, { ...SAVED, comment: null, commentStatus: 'NONE' }] })
    await userEvent.click(await screen.findByRole('radio', { name: '3 stars' }))
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByText('Thank you for your rating!')).toBeInTheDocument()
    expect(postBody(fetchMock)).toEqual({ rating: 3, comment: null })
  })

  it('403: says the product must be delivered first and keeps the form', async () => {
    open(USER, { [POST]: [403, { message: 'x' }] })
    await userEvent.click(await screen.findByRole('radio', { name: '2 stars' }))
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You can review this product after it has been delivered to you')
    expect(screen.getByRole('button', { name: 'Submit review' })).toBeEnabled()
  })

  it('409: says it was reviewed already and hides the form', async () => {
    open(USER, { [POST]: [409, { message: 'dup' }] })
    await userEvent.click(await screen.findByRole('radio', { name: '2 stars' }))
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByText('You have already reviewed this product')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit review' })).not.toBeInTheDocument()
  })

  it('400: shows the field errors next to the fields', async () => {
    open(USER, {
      [POST]: [400, { message: 'Validation failed', fieldErrors: { comment: 'Comment must be at most 2000 characters' } }],
    })
    await userEvent.click(await screen.findByRole('radio', { name: '4 stars' }))
    await userEvent.type(screen.getByLabelText('Comment (optional)'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }))
    const comment = screen.getByLabelText('Comment (optional)')
    await waitFor(() => expect(comment).toHaveAccessibleDescription(/at most 2000 characters/))
    expect(comment).toBeInvalid()
  })

  it('shows the server message for any other failure', async () => {
    open(USER, { [POST]: [500, { message: 'Boom' }] })
    await userEvent.click(await screen.findByRole('radio', { name: '4 stars' }))
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom')
  })
})
