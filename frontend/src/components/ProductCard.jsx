import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { fetchProduct } from '../api/products'
import { useCart } from '../cart/cartContext'
import { formatPrice } from '../utils/money'

const LOW_STOCK = 5

function stockBadge(stock) {
  if (stock <= 0) return { label: 'Out of stock', tone: 'out' }
  if (stock <= LOW_STOCK) return { label: `Only ${stock} left`, tone: 'low' }
  return { label: 'In stock', tone: 'in' }
}

export default function ProductCard({ product }) {
  const { addItem } = useCart()
  const [adding, setAdding] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const { id, slug, name, price, discountedPrice, rating, stock, imageUrl } = product
  const hasDiscount = discountedPrice != null && discountedPrice < price
  const unitPrice = hasDiscount ? discountedPrice : price
  const badge = stockBadge(stock)
  const rated = Number(rating) > 0
  const isOutOfStock = stock <= 0

  useEffect(() => {
    if (!toastMessage) return
    const timer = setTimeout(() => setToastMessage(null), 2600)
    return () => clearTimeout(timer)
  }, [toastMessage])

  async function handleQuickAdd(e) {
    // Kartı saran <Link>'in detay sayfasına yönlendirmesini engelle
    e.preventDefault()
    e.stopPropagation()

    if (isOutOfStock || adding) return
    setAdding(true)

    try {
      // Liste API'sinde variants varsa doğrudan kullan, yoksa ürün detayından stoktaki ilk varyantı al
      let variants = product.variants
      if (!Array.isArray(variants) || variants.length === 0) {
        const fullProduct = await fetchProduct(slug)
        variants = fullProduct?.variants ?? []
      }

      const firstAvailable = variants.find((v) => v.stock > 0)

      if (firstAvailable) {
        addItem(
          {
            variantId: firstAvailable.id,
            productId: id,
            slug,
            name,
            size: firstAvailable.size,
            color: firstAvailable.color,
            price: unitPrice,
            image: imageUrl,
          },
          1,
          firstAvailable.stock,
        )
        setToastMessage(`Added to cart: ${name}`)
      }
    } catch {
      // Hata durumunda sessizce sıfırla
    } finally {
      setAdding(false)
    }
  }

  return (
    <>
      <Link to={`/product/${slug}`} className="product-card" aria-label={name}>
        <div className="product-card-image">
          <img src={imageUrl} alt="" loading="lazy" />
          <span className={`stock-badge stock-badge-${badge.tone}`}>{badge.label}</span>
        </div>
        <h3 className="product-card-name">{name}</h3>
        <div className="product-card-row">
          <span className="product-price">
            {hasDiscount ? (
              <>
                <button
                  type="button"
                  className="quick-add-pill"
                  disabled={isOutOfStock || adding}
                  onClick={handleQuickAdd}
                  aria-label={`Add ${name} to cart`}
                >
                  {formatPrice(discountedPrice)}
                </button>
                <s aria-label="Original price">{formatPrice(price)}</s>
              </>
            ) : (
              <button
                type="button"
                className="quick-add-pill"
                disabled={isOutOfStock || adding}
                onClick={handleQuickAdd}
                aria-label={`Add ${name} to cart`}
              >
                {formatPrice(price)}
              </button>
            )}
          </span>
          {rated && (
            <span className="product-rating" aria-label={`Rating ${Number(rating).toFixed(1)} out of 5`}>
              ★ {Number(rating).toFixed(1)}
            </span>
          )}
        </div>
      </Link>

      {toastMessage &&
        createPortal(
          <div className="cart-toast" role="status" aria-live="polite">
            <span className="cart-toast-check" aria-hidden="true">✓</span>
            <span>{toastMessage}</span>
          </div>,
          document.body,
        )}
    </>
  )
}