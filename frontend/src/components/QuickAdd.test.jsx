import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchProduct } from '../api/products'
import { CartContext } from '../cart/cartContext'
import QuickAdd from './QuickAdd'

vi.mock('../api/products', () => ({ fetchProduct: vi.fn() }))

const CARD = { id: 7, slug: 'linen-shirt', name: 'Linen Shirt', stock: 9, imageUrl: '/card.jpg' }

const DETAIL = {
  id: 7,
  slug: 'linen-shirt',
  name: 'Linen Shirt',
  price: 50,
  discountedPrice: 40,
  images: ['/linen-1.jpg'],
  variants: [
    { id: 71, size: 'M', color: 'White', stock: 4 },
    { id: 72, size: 'L', color: 'White', stock: 0 },
    { id: 73, size: 'L', color: 'Blue', stock: 5 },
  ],
}

function renderQuickAdd(product = CARD) {
  const addItem = vi.fn()
  render(
    <CartContext.Provider value={{ addItem }}>
      <QuickAdd product={product} />
    </CartContext.Provider>,
  )
  return addItem
}

describe('QuickAdd', () => {
  beforeEach(() => {
    fetchProduct.mockReset()
    fetchProduct.mockResolvedValue(DETAIL)
  })

  it('shows only the variants that are in stock', async () => {
    const user = userEvent.setup()
    renderQuickAdd()

    await user.click(screen.getByRole('button', { name: 'Quick add Linen Shirt' }))

    const picker = await screen.findByRole('group', { name: 'Quick add Linen Shirt' })
    expect(await within(picker).findByRole('button', { name: 'M / White' })).toBeInTheDocument()
    expect(within(picker).getByRole('button', { name: 'L / Blue' })).toBeInTheDocument()
    expect(within(picker).queryByRole('button', { name: 'L / White' })).not.toBeInTheDocument()
  })

  it('adds one item of the chosen variant at the price the customer pays', async () => {
    const user = userEvent.setup()
    const addItem = renderQuickAdd()

    await user.click(screen.getByRole('button', { name: 'Quick add Linen Shirt' }))
    await user.click(await screen.findByRole('button', { name: 'L / Blue' }))

    expect(addItem).toHaveBeenCalledWith(
      expect.objectContaining({ variantId: 73, productId: 7, size: 'L', color: 'Blue', price: 40, image: '/linen-1.jpg' }),
      1,
      5,
    )
    // The cart's notification says what was added; the picker just closes.
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  it('adds the only variant in stock straight away', async () => {
    fetchProduct.mockResolvedValue({ ...DETAIL, variants: [DETAIL.variants[0], DETAIL.variants[1]] })
    const user = userEvent.setup()
    const addItem = renderQuickAdd()

    await user.click(screen.getByRole('button', { name: 'Quick add Linen Shirt' }))

    await waitFor(() => expect(addItem).toHaveBeenCalledWith(expect.objectContaining({ variantId: 71 }), 1, 4))
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  it('says so when the sizes cannot be loaded', async () => {
    fetchProduct.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup()
    const addItem = renderQuickAdd()

    await user.click(screen.getByRole('button', { name: 'Quick add Linen Shirt' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the sizes')
    expect(addItem).not.toHaveBeenCalled()
  })

  it('closes with Escape', async () => {
    const user = userEvent.setup()
    renderQuickAdd()

    await user.click(screen.getByRole('button', { name: 'Quick add Linen Shirt' }))
    expect(screen.getByRole('group')).toBeInTheDocument()
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  it('is not shown for a product that is out of stock', () => {
    renderQuickAdd({ ...CARD, stock: 0 })

    expect(screen.queryByRole('button', { name: /Quick add/ })).not.toBeInTheDocument()
  })

  it('is not shown outside the store cart', () => {
    render(<QuickAdd product={CARD} />)

    expect(screen.queryByRole('button', { name: /Quick add/ })).not.toBeInTheDocument()
  })
})
