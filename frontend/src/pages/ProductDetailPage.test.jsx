import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockApi, renderApp } from '../test/renderApp'

const PRODUCT = {
  id: 7, slug: 'oud-amber', name: 'Oud & Amber', price: 120, discountedPrice: 100,
  images: ['/one.jpg', '/two.jpg'],
  description: 'Warm and woody.',
  model: 'NM-007', serialNumber: 'SN-12345', warrantyStatus: '2 years', distributor: 'Perfumerie Ltd',
  variants: [
    { id: 71, size: '30ml', color: 'Amber', stock: 8 },
    { id: 72, size: '30ml', color: 'Clear', stock: 0 },
    { id: 73, size: '50ml', color: 'Amber', stock: 3 },
    { id: 74, size: '50ml', color: 'Clear', stock: 12 },
  ],
}

const NO_REVIEWS = { content: [], totalPages: 0 }
const reviewsRoute = (productId, page = 0) => `GET /api/products/${productId}/reviews?page=${page}&size=5`

/** Opens the product page. The reviews below it are empty unless routes says otherwise. */
const open = (product = PRODUCT, routes = {}) => {
  const fetchMock = mockApi({
    [`GET /api/products/${product.slug}`]: [200, product],
    [reviewsRoute(product.id)]: [200, NO_REVIEWS],
    ...routes,
  })
  renderApp(`/product/${product.slug}`)
  return fetchMock
}

describe('ProductDetailPage', () => {
  it('shows name, prices and description', async () => {
    open()
    expect(await screen.findByRole('heading', { name: 'Oud & Amber' })).toBeInTheDocument()
    expect(screen.getByText('$100.00')).toBeInTheDocument()
    expect(screen.getByLabelText('Original price')).toHaveTextContent('$120.00')
    expect(screen.getByText('Warm and woody.')).toBeInTheDocument()
  })

  it('shows how many were sold under the price', async () => {
    open({ ...PRODUCT, salesCount: 1234 })
    expect(await screen.findByText('1,234 sold')).toBeInTheDocument()
  })

  it('shows model, serial number, warranty and distributor', async () => {
    open()
    await screen.findByRole('heading', { name: 'Oud & Amber' })
    expect(screen.getByText('NM-007')).toBeInTheDocument()
    expect(screen.getByText('SN-12345')).toBeInTheDocument()
    expect(screen.getByText('2 years')).toBeInTheDocument()
    expect(screen.getByText('Perfumerie Ltd')).toBeInTheDocument()
  })

  it('switches the main image from the gallery thumbnails', async () => {
    open()
    const main = await screen.findByRole('img', { name: 'Oud & Amber' })
    expect(main).toHaveAttribute('src', '/one.jpg')
    await userEvent.click(screen.getByRole('button', { name: 'Show image 2' }))
    expect(main).toHaveAttribute('src', '/two.jpg')
  })

  it('starts on the first variant that is in stock and shows its stock', async () => {
    open()
    expect(await screen.findByText('Stock: 8')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '30ml' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Amber' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('updates the stock when the size changes', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByRole('button', { name: '50ml' }))
    expect(screen.getByText('Stock: 3')).toBeInTheDocument()
  })

  it('updates the stock when the color changes', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByRole('button', { name: '50ml' }))
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByText('Stock: 12')).toBeInTheDocument()
  })

  it('disables an out-of-stock variant', async () => {
    open()
    await screen.findByText('Stock: 8')
    // 30ml + Clear has no stock, so Clear cannot be chosen while 30ml is selected.
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Amber' })).toBeEnabled()
  })

  it('adds the selected variant and quantity to the cart', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByRole('button', { name: '50ml' }))
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }))
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart' }))

    // The notification in the corner says what was added, and the button confirms it (SCRUM-55).
    expect(screen.getByRole('status')).toHaveTextContent('50ml / Clear × 2')
    expect(await screen.findByRole('button', { name: 'Added ✓' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cart (2)' })).toBeInTheDocument()
    const [line] = JSON.parse(localStorage.getItem('cart'))
    expect(line).toMatchObject({ variantId: 74, size: '50ml', color: 'Clear', quantity: 2, price: 100 })
  })

  it('keeps separate cart lines for different variants', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart' }))
    await userEvent.click(screen.getByRole('button', { name: '50ml' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart' }))
    const ids = JSON.parse(localStorage.getItem('cart')).map((l) => l.variantId)
    expect(ids).toEqual([71, 73])
  })

  it('does not let the quantity go above the stock', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByRole('button', { name: '50ml' }))
    const plus = screen.getByRole('button', { name: 'Increase quantity' })
    await userEvent.click(plus)
    await userEvent.click(plus)
    expect(screen.getByLabelText('Quantity')).toHaveValue('3')
    expect(plus).toBeDisabled()
  })

  it('resets the quantity to 1 when the variant changes', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    await userEvent.click(screen.getByRole('button', { name: '50ml' }))
    expect(screen.getByLabelText('Quantity')).toHaveValue('1')
  })

  it('disables Add to cart when every variant is out of stock', async () => {
    open({ ...PRODUCT, variants: PRODUCT.variants.map((v) => ({ ...v, stock: 0 })) })
    expect(await screen.findByText('Out of stock')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeDisabled()
  })

  it('shows a not found message for an unknown slug', async () => {
    mockApi({ 'GET /api/products/nope': [404, { message: 'Product not found' }] })
    renderApp('/product/nope')
    expect(await screen.findByText(/Product not found/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to products' })).toHaveAttribute('href', '/products')
  })

  it('shows an error when loading fails', async () => {
    mockApi({ 'GET /api/products/oud-amber': [500, { message: 'Boom' }] })
    renderApp('/product/oud-amber')
    expect(await screen.findByRole('alert')).toHaveTextContent('Boom')
  })
})

describe('ProductDetailPage clothing details (SCRUM-41)', () => {
  it('shows material, fit and care instructions', async () => {
    open({ ...PRODUCT, material: '100% cotton', fit: 'Regular', careInstructions: 'Machine wash at 30°C' })
    await screen.findByRole('heading', { name: 'Oud & Amber' })
    expect(screen.getByText('Material')).toBeInTheDocument()
    expect(screen.getByText('100% cotton')).toBeInTheDocument()
    expect(screen.getByText('Regular')).toBeInTheDocument()
    expect(screen.getByText('Machine wash at 30°C')).toBeInTheDocument()
  })

  it('leaves out the rows a product does not have', async () => {
    open()
    await screen.findByRole('heading', { name: 'Oud & Amber' })
    expect(screen.queryByText('Material')).not.toBeInTheDocument()
    expect(screen.queryByText('Fit')).not.toBeInTheDocument()
    expect(screen.queryByText('Care instructions')).not.toBeInTheDocument()
  })
})

describe('ProductDetailPage reviews (SCRUM-41)', () => {
  const ADA = { id: 1, rating: 5, comment: 'Lovely scent.', authorName: 'Ada L.', createdAt: '2026-11-30T12:00:00Z' }
  // A rating whose comment is not approved yet: the backend sends comment: null.
  const ALAN = { id: 2, rating: 3, comment: null, authorName: 'Alan T.', createdAt: '2026-11-29T12:00:00Z' }
  const RATED = { ...PRODUCT, rating: 4, ratingCount: 2 }

  it('shows the average, the number of ratings and each review', async () => {
    open(RATED, { [reviewsRoute(7)]: [200, { content: [ADA, ALAN], totalPages: 1 }] })

    expect(await screen.findByText('Lovely scent.')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Average rating 4.0 out of 5' })).toBeInTheDocument()
    expect(screen.getByText('2 ratings')).toBeInTheDocument()

    const [first, second] = within(screen.getByRole('list', { name: 'Customer reviews' })).getAllByRole('listitem')
    expect(within(first).getByRole('img', { name: '5 out of 5 stars' })).toBeInTheDocument()
    expect(within(first).getByText('Ada L.')).toBeInTheDocument()
    expect(within(first).getByText('30 Nov 2026')).toBeInTheDocument()
    expect(within(second).getByText('Alan T.')).toBeInTheDocument()
    expect(second.querySelector('.review-comment')).toBeNull()
  })

  it('says so when nobody has rated the product', async () => {
    open({ ...PRODUCT, rating: 0, ratingCount: 0 })
    expect(await screen.findByText('No reviews yet.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Customer reviews' })).not.toBeInTheDocument()
  })

  it('loads more reviews a page at a time', async () => {
    open(RATED, {
      [reviewsRoute(7, 0)]: [200, { content: [ADA], totalPages: 2 }],
      [reviewsRoute(7, 1)]: [200, { content: [ALAN], totalPages: 2 }],
    })
    await screen.findByText('Lovely scent.')

    await userEvent.click(screen.getByRole('button', { name: 'Show more reviews' }))

    expect(await screen.findByText('Alan T.')).toBeInTheDocument()
    expect(screen.getByText('Ada L.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show more reviews' })).not.toBeInTheDocument()
  })

  it('shows an error when the reviews cannot be loaded', async () => {
    open(RATED, { [reviewsRoute(7)]: [500, { message: 'Boom' }] })
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the reviews: Boom')
  })
})

describe('ProductDetailPage layout (SCRUM-53)', () => {
  const CLOTHING = { ...PRODUCT, material: '100% cotton', fit: 'Regular', careInstructions: 'Machine wash at 30°C' }

  it('keeps only the buying part next to the images', async () => {
    open(CLOTHING)
    const buying = (await screen.findByRole('heading', { name: 'Oud & Amber' })).closest('.product-info')

    expect(within(buying).getByText('$100.00')).toBeInTheDocument()
    expect(within(buying).getByRole('group', { name: 'Size' })).toBeInTheDocument()
    expect(within(buying).getByRole('group', { name: 'Color' })).toBeInTheDocument()
    expect(within(buying).getByLabelText('Quantity')).toBeInTheDocument()
    expect(within(buying).getByRole('button', { name: 'Add to cart' })).toBeInTheDocument()
    expect(within(buying).queryByText('Warm and woody.')).not.toBeInTheDocument()
    expect(within(buying).queryByText('NM-007')).not.toBeInTheDocument()
    expect(within(buying).queryByText('100% cotton')).not.toBeInTheDocument()
  })

  it('groups the long details under Product details, all visible', async () => {
    open(CLOTHING)
    const details = await screen.findByRole('region', { name: 'Product details' })

    expect(within(details).getByRole('heading', { name: 'About' })).toBeInTheDocument()
    expect(within(details).getByText('Warm and woody.')).toBeVisible()
    expect(within(details).getByRole('heading', { name: 'Fabric & care' })).toBeInTheDocument()
    expect(within(details).getByText('100% cotton')).toBeVisible()
    expect(within(details).getByText('Machine wash at 30°C')).toBeVisible()
    expect(within(details).getByRole('heading', { name: 'Product info' })).toBeInTheDocument()
    expect(within(details).getByText('NM-007')).toBeVisible()
    expect(within(details).getByText('SN-12345')).toBeVisible()
    expect(within(details).getByText('2 years')).toBeVisible()
    expect(within(details).getByText('Perfumerie Ltd')).toBeVisible()
  })

  it('leaves out Fabric & care when the product has none of those details', async () => {
    open()
    await screen.findByRole('region', { name: 'Product details' })
    expect(screen.queryByRole('heading', { name: 'Fabric & care' })).not.toBeInTheDocument()
  })

  it('shows the product details above the reviews', async () => {
    open()
    const details = await screen.findByRole('region', { name: 'Product details' })
    const reviews = screen.getByRole('heading', { name: 'Reviews' })
    expect(details.compareDocumentPosition(reviews) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

// SCRUM-51: the quantity on the product page can be typed.
describe('ProductDetailPage typed quantity', () => {
  it('adds a typed quantity to the cart, even when Add to cart is clicked right after typing', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByLabelText('Quantity'))
    await userEvent.keyboard('4')
    await userEvent.click(screen.getByRole('button', { name: 'Add to cart' }))

    const [line] = JSON.parse(localStorage.getItem('cart'))
    expect(line.quantity).toBe(4)
  })

  it('corrects a typed quantity above the stock to the stock', async () => {
    open()
    await screen.findByText('Stock: 8')
    await userEvent.click(screen.getByRole('button', { name: '50ml' }))
    await userEvent.click(screen.getByLabelText('Quantity'))
    await userEvent.keyboard('50{Enter}')

    expect(screen.getByLabelText('Quantity')).toHaveValue('3')
  })
})
