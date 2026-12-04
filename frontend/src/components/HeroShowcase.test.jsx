import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import HeroShowcase from './HeroShowcase'

const product = (id, name, extra = {}) => ({
  id, slug: `product-${id}`, name, price: 100, discountedPrice: 100, imageUrl: null, ...extra,
})

const PRODUCTS = [product(1, 'Ribbed Tee'), product(2, 'Linen Blouse', { discountedPrice: 80 }), product(3, 'Kids Hoodie')]

function renderHero(products) {
  render(
    <MemoryRouter>
      <HeroShowcase products={products} />
    </MemoryRouter>,
  )
}

describe('HeroShowcase', () => {
  it('shows only the welcome panel while products load', () => {
    renderHero(null)

    expect(screen.getByRole('heading', { level: 1, name: 'Welcome' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Shop all products' })).toHaveAttribute('href', '/products')
    expect(screen.queryByRole('button', { name: 'Next product' })).not.toBeInTheDocument()
  })

  it('features the first product with a link to its page', () => {
    renderHero(PRODUCTS)

    expect(screen.getByRole('link', { name: 'Ribbed Tee' })).toHaveAttribute('href', '/product/product-1')
    expect(screen.getByRole('link', { name: 'View Ribbed Tee' })).toHaveAttribute('href', '/product/product-1')
    expect(screen.getByText('Best seller')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Up next\s*Linen Blouse/ })).toBeInTheDocument()
  })

  it('moves between products with the arrows and wraps around', async () => {
    renderHero(PRODUCTS)

    await userEvent.click(screen.getByRole('button', { name: 'Next product' }))
    expect(screen.getByRole('link', { name: 'Linen Blouse' })).toBeInTheDocument()
    expect(screen.getByText('20% off')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Previous product' }))
    await userEvent.click(screen.getByRole('button', { name: 'Previous product' }))
    expect(screen.getByRole('link', { name: 'Kids Hoodie' })).toBeInTheDocument()
  })

  it('jumps to a product from the ruler and marks it as current', async () => {
    renderHero(PRODUCTS)
    const tick = screen.getByRole('button', { name: 'Show Kids Hoodie' })

    await userEvent.click(tick)

    expect(tick).toHaveAttribute('aria-current', 'true')
    expect(screen.getByRole('link', { name: 'Kids Hoodie' })).toBeInTheDocument()
  })
})
