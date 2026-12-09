import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import CartProvider from '../cart/CartProvider'
import { useCart } from '../cart/cartContext'
import CartLink from './CartLink'
import CartToast from './CartToast'

// SCRUM-55: what the customer sees after adding to the cart.

const SHIRT = {
  variantId: 11,
  productId: 1,
  slug: 'oxford-shirt',
  name: 'Oxford Shirt',
  size: 'M',
  color: 'Blue',
  price: 40,
  image: '/shirt.jpg',
}

function AddButton({ quantity = 1, stock = 5 }) {
  const { addItem } = useCart()
  return <button onClick={() => addItem(SHIRT, quantity, stock)}>add</button>
}

function renderStore({ user = null, quantity, stock } = {}) {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user }}>
        <CartProvider>
          <CartLink />
          <AddButton quantity={quantity} stock={stock} />
          <CartToast />
        </CartProvider>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('add to cart notification', () => {
  it('shows the photo, name and variant of what was added', async () => {
    renderStore({ quantity: 2 })

    await userEvent.click(screen.getByRole('button', { name: 'add' }))

    const toast = screen.getByRole('status')
    expect(toast).toHaveTextContent('Added to cart')
    expect(toast).toHaveTextContent('Oxford Shirt')
    expect(toast).toHaveTextContent('M / Blue × 2')
    expect(toast.querySelector('img')).toHaveAttribute('src', '/shirt.jpg')
    expect(within(toast).getByRole('link', { name: 'View cart' })).toHaveAttribute('href', '/cart')
  })

  it('says how many were really added when the stock runs out', async () => {
    renderStore({ quantity: 4, stock: 5 })

    await userEvent.click(screen.getByRole('button', { name: 'add' }))
    await userEvent.click(screen.getByRole('button', { name: 'add' }))

    expect(screen.getByRole('status')).toHaveTextContent('M / Blue × 1')
  })

  it('says so when all the stock is already in the cart', async () => {
    renderStore({ quantity: 5, stock: 5 })

    await userEvent.click(screen.getByRole('button', { name: 'add' }))
    await userEvent.click(screen.getByRole('button', { name: 'add' }))

    expect(screen.getByRole('status')).toHaveTextContent('Already in your cart')
    expect(screen.getByRole('status')).toHaveTextContent('all 5 in stock are in your cart')
  })

  it("shows the backend's reason when a customer's add fails", async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (path, { method }) =>
      method === 'POST'
        ? new Response(JSON.stringify({ status: 409, message: 'Only 3 left in stock' }), { status: 409 })
        : new Response('[]', { status: 200 }),
    )
    renderStore({ user: { id: 1, role: 'CUSTOMER' } })

    await userEvent.click(screen.getByRole('button', { name: 'add' }))

    const toast = await screen.findByRole('status')
    expect(toast).toHaveTextContent('Not added')
    expect(toast).toHaveTextContent('Only 3 left in stock')
    expect(within(toast).queryByRole('link', { name: 'View cart' })).not.toBeInTheDocument()
  })

  it('closes with its close button', async () => {
    renderStore()

    await userEvent.click(screen.getByRole('button', { name: 'add' }))
    await userEvent.click(screen.getByRole('button', { name: 'Close notification' }))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('closes by itself after a few seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      renderStore()
      await userEvent.click(screen.getByRole('button', { name: 'add' }))
      expect(screen.getByRole('status')).toBeInTheDocument()

      act(() => vi.advanceTimersByTime(4000))

      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('cart badge in the header', () => {
  it('shows the number of items and jumps when it goes up', async () => {
    renderStore({ quantity: 2 })
    const link = screen.getByRole('link', { name: 'Cart (0)' })
    expect(link.querySelector('.cart-count')).not.toHaveClass('cart-count-jump')

    await userEvent.click(screen.getByRole('button', { name: 'add' }))

    const updated = screen.getByRole('link', { name: 'Cart (2)' })
    expect(updated.querySelector('.cart-count')).toHaveTextContent('2')
    expect(updated.querySelector('.cart-count')).toHaveClass('cart-count-jump')
  })
})
