import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchProduct } from '../api/products'
import { useCart } from '../cart/cartContext'
import ProductDetailsSection from '../components/ProductDetailsSection'
import QuantityInput from '../components/QuantityInput'
import ReviewsSection from '../components/ReviewsSection'
import WishlistButton from '../components/WishlistButton'
import { formatPrice } from '../utils/money'
import { formatSold } from '../utils/sales'
import './products.css'

const unique = (values) => [...new Set(values)]

export default function ProductDetailPage() {
  const { slug } = useParams()
  const { addItem } = useCart()
  const [state, setState] = useState({ slug: null, status: 'loading', product: null, error: null })
  const [size, setSize] = useState(null)
  const [color, setColor] = useState(null)
  const [quantity, setQuantity] = useState(1)
  const [imageIndex, setImageIndex] = useState(0)
  // 'idle', 'busy' while a customer's cart is being saved, then 'done' for a moment (SCRUM-55).
  const [addState, setAddState] = useState('idle')

  useEffect(() => {
    let cancelled = false
    fetchProduct(slug)
      .then((product) => {
        if (cancelled) return
        // Start on the first variant that can be bought.
        const first = product.variants.find((v) => v.stock > 0) ?? product.variants[0]
        setSize(first?.size ?? null)
        setColor(first?.color ?? null)
        setQuantity(1)
        setImageIndex(0)
        setAddState('idle')
        setState({ slug, status: 'ok', product, error: null })
      })
      .catch((error) => {
        if (cancelled) return
        setState({ slug, status: error.status === 404 ? 'notfound' : 'error', product: null, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  // The "Added" look on the button goes back to normal after a moment.
  useEffect(() => {
    if (addState !== 'done') return undefined
    const timer = setTimeout(() => setAddState('idle'), 1200)
    return () => clearTimeout(timer)
  }, [addState])

  if (state.slug !== slug) return <p aria-busy="true">Loading product…</p>
  if (state.status === 'notfound') {
    return (
      <p>
        Product not found. <Link to="/products">Back to products</Link>
      </p>
    )
  }
  if (state.status === 'error') return <p role="alert" className="form-error">Could not load the product: {state.error}</p>

  const { product } = state
  const sizes = unique(product.variants.map((v) => v.size))
  const colors = unique(product.variants.map((v) => v.color))
  const variant = product.variants.find((v) => v.size === size && v.color === color)
  const stock = variant?.stock ?? 0
  const hasDiscount = product.discountedPrice != null && product.discountedPrice < product.price
  const sold = formatSold(product.salesCount)
  const unitPrice = hasDiscount ? product.discountedPrice : product.price

  // An option is disabled when no variant with that option (and the other selected option) has stock.
  const canBuy = (s, c) => product.variants.some((v) => v.size === s && v.color === c && v.stock > 0)

  function choose(setter, value) {
    setter(value)
    setQuantity(1)
    setAddState('idle')
  }

  function handleAdd() {
    if (!variant || stock <= 0 || addState === 'busy') return
    setAddState('busy')
    // The notification in the corner says what was added (SCRUM-55).
    Promise.resolve(
      addItem(
        {
          variantId: variant.id,
          productId: product.id,
          slug: product.slug,
          name: product.name,
          size: variant.size,
          color: variant.color,
          price: unitPrice,
          image: product.images?.[0],
        },
        quantity,
        stock,
      ),
    ).then((added) => setAddState(added === false ? 'idle' : 'done'))
  }

  return (
    <article className="product-page">
      {/* Images and the buying part side by side. Kept in their own grid so the sticky gallery
          stops at the end of the buying part instead of sliding over the sections below (SCRUM-53). */}
      <div className="product-detail">
        <div className="product-gallery">
          <img className="product-gallery-main" src={product.images[imageIndex]} alt={product.name} />
          <div className="product-gallery-thumbs">
            {product.images.map((src, i) => (
              <button
                key={src + i}
                type="button"
                aria-label={`Show image ${i + 1}`}
                aria-pressed={i === imageIndex}
                onClick={() => setImageIndex(i)}
              >
                <img src={src} alt="" />
              </button>
            ))}
          </div>
        </div>

        <div className="product-info">
          <h1>{product.name}</h1>
          <p className="product-price product-price-large">
            {hasDiscount ? (
              <>
                <strong>{formatPrice(product.discountedPrice)}</strong>
                <s aria-label="Original price">{formatPrice(product.price)}</s>
              </>
            ) : (
              <strong>{formatPrice(product.price)}</strong>
            )}
          </p>
          {sold && <p className="product-sold">{sold}</p>}
          <fieldset className="option-group">
            <legend>Size</legend>
            {sizes.map((s) => (
              <button
                key={s}
                type="button"
                className="option-chip"
                aria-pressed={s === size}
                disabled={!canBuy(s, color)}
                onClick={() => choose(setSize, s)}
              >
                {s}
              </button>
            ))}
          </fieldset>

          <fieldset className="option-group">
            <legend>Color</legend>
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                className="option-chip"
                aria-pressed={c === color}
                disabled={!canBuy(size, c)}
                onClick={() => choose(setColor, c)}
              >
                {c}
              </button>
            ))}
          </fieldset>

          <p className={`stock-line ${stock <= 0 ? 'stock-line-out' : ''}`} aria-live="polite">
            {stock <= 0 ? 'Out of stock' : `Stock: ${stock}`}
          </p>

          <div className="buy-row">
            <QuantityInput value={quantity} max={stock} onChange={setQuantity} />
            <button
              type="button"
              className={`primary-button${addState === 'busy' ? ' is-busy' : ''}${addState === 'done' ? ' is-done' : ''}`}
              disabled={stock <= 0}
              aria-busy={addState === 'busy'}
              onClick={handleAdd}
            >
              {addState === 'busy' ? 'Adding…' : addState === 'done' ? 'Added ✓' : 'Add to cart'}
            </button>
            {/* key: an error message of one product does not stay on the next. */}
            <WishlistButton key={product.id} product={product} className="wishlist-on-page" />
          </div>
        </div>
      </div>

      {/* The long details, then the reviews, below the buying area (SCRUM-53). */}
      <ProductDetailsSection product={product} />

      {/* key: a new product starts the reviews again from page 1. */}
      <ReviewsSection key={product.id} productId={product.id} rating={product.rating} ratingCount={product.ratingCount ?? 0} />
    </article>
  )
}
