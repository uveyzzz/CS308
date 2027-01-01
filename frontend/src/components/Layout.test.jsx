import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { getToken, setToken } from '../api/client'
import { USER, mockApi, renderApp } from '../test/renderApp'

// The whole app renders here, which can take over a second when all test files run at once.
const SLOW = { timeout: 3000 }

const SHIRT = {
  id: 5,
  slug: 'linen-shirt',
  name: 'Linen Shirt',
  price: 50,
  images: ['/shirt.jpg'],
  variants: [{ id: 51, size: 'M', color: 'White', stock: 9 }],
}
const STAFF = { ...USER, id: 2, fullName: 'Mert', role: 'PRODUCT_MANAGER' }

const ROUTES = {
  'GET /api/me': [200, USER],
  'GET /api/orders/mine?page=0&size=10': [200, { content: [], totalPages: 0 }],
  'GET /api/products/linen-shirt': [200, SHIRT],
  'GET /api/products/5/reviews?page=0&size=5': [200, { content: [], totalPages: 0 }],
  'GET /api/products/5/reviews/mine': [204],
}

const heading = (name) => screen.findByRole('heading', { name }, SLOW)

async function logInAgain(user) {
  // Before the fix, logging out of a protected page already showed this form.
  if (!screen.queryByLabelText('Email')) await user.click(screen.getByRole('link', { name: 'Log in' }))
  await user.type(await screen.findByLabelText('Email'), 'someone@example.com')
  await user.type(screen.getByLabelText('Password'), 'long-enough')
  await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log in' }))
}

describe('Logging out (SCRUM-77)', () => {
  it('goes to the home page from a product page', async () => {
    setToken('abc')
    mockApi(ROUTES)
    const user = userEvent.setup()
    renderApp('/product/linen-shirt')
    await heading('Linen Shirt')

    await user.click(await screen.findByRole('button', { name: 'Log out' }))

    expect(await heading('Welcome')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Linen Shirt' })).not.toBeInTheDocument()
    expect(getToken()).toBeNull()
  })

  it('goes to the home page, not the login page, from a page that needs a login', async () => {
    setToken('abc')
    mockApi(ROUTES)
    const user = userEvent.setup()
    renderApp('/account/orders')
    await heading('My orders')

    await user.click(screen.getByRole('button', { name: 'Log out' }))

    expect(await heading('Welcome')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Log in' })).not.toBeInTheDocument()
  })

  it.each([
    ['another customer', { ...USER, id: 3, fullName: 'Grace' }],
    ['a staff member', STAFF],
  ])('starts %s who logs in next on the home page', async (_, next) => {
    setToken('abc')
    mockApi({ ...ROUTES, 'POST /api/auth/login': [200, { token: 'next', user: next }] })
    const user = userEvent.setup()
    renderApp('/account/orders')
    await heading('My orders')
    await user.click(screen.getByRole('button', { name: 'Log out' }))

    await logInAgain(user)

    expect(await heading('Welcome')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'My orders' })).not.toBeInTheDocument()
    expect(getToken()).toBe('next')
  })
})
