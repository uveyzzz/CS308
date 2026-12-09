import { useContext, useEffect, useState } from 'react'
import { fetchProduct } from '../api/products'
import { CartContext } from '../cart/cartContext'
import './quick-add.css'

/**
 * "Quick add" on a product card (SCRUM-48): add a product to the cart without opening its page.
 *
 * Clothes need a size and colour, so the button opens a small picker on the card. The variants are
 * loaded only when the picker opens, because the product list does not include them. Only variants
 * in stock can be picked; if exactly one is in stock it is added straight away. Adds 1 item, the
 * same way the product page does.
 *
 * Shown only inside the store's CartProvider: a card rendered on its own (in a test, for example)
 * has no cart, so it shows no quick add.
 */
export default function QuickAdd({ product }) {
  const cart = useContext(CartContext)
  const [open, setOpen] = useState(false)
  // null until loaded, then the product with its variants.
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState(null)
  const [added, setAdded] = useState(null)

  // Escape closes the picker.
  useEffect(() => {
    if (!open) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  // The "Added" message closes the picker after a moment.
  useEffect(() => {
    if (!added) return undefined
    const timer = setTimeout(() => {
      setAdded(null)
      setOpen(false)
    }, 1500)
    return () => clearTimeout(timer)
  }, [added])

  if (!cart || product.stock <= 0) return null

  function add(full, variant) {
    const hasDiscount = full.discountedPrice != null && full.discountedPrice < full.price
    cart.addItem(
      {
        variantId: variant.id,
        productId: full.id,
        slug: full.slug,
        name: full.name,
        size: variant.size,
        color: variant.color,
        price: hasDiscount ? full.discountedPrice : full.price,
        image: full.images?.[0] ?? product.imageUrl,
      },
      1,
      variant.stock,
    )
    setAdded(`${variant.size} / ${variant.color}`)
  }

  async function openPicker() {
    setOpen(true)
    setError(null)
    setAdded(null)
    try {
      // Loaded again on every open, so the stock shown is never stale.
      const full = await fetchProduct(product.slug)
      setDetail(full)
      const inStock = full.variants.filter((v) => v.stock > 0)
      if (inStock.length === 1) add(full, inStock[0])
    } catch {
      setError('Could not load the sizes. Try again.')
    }
  }

  const inStock = detail ? detail.variants.filter((v) => v.stock > 0) : []

  let body
  if (added) {
    body = (
      <p className="quick-add-message" role="status">
        Added {added}
      </p>
    )
  } else if (error) {
    body = (
      <p className="quick-add-message quick-add-error" role="alert">
        {error}
      </p>
    )
  } else if (!detail) {
    body = (
      <p className="quick-add-message" role="status">
        Loading sizes…
      </p>
    )
  } else if (inStock.length === 0) {
    body = <p className="quick-add-message">Sold out</p>
  } else {
    body = (
      <div className="quick-add-options">
        {inStock.map((variant) => (
          <button key={variant.id} type="button" onClick={() => add(detail, variant)}>
            {variant.size} / {variant.color}
          </button>
        ))}
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        className="quick-add-button"
        aria-label={`Quick add ${product.name}`}
        aria-expanded={open}
        onClick={open ? () => setOpen(false) : openPicker}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <div className="quick-add-panel" role="group" aria-label={`Quick add ${product.name}`}>
          <div className="quick-add-head">
            <span>Size and colour</span>
            <button type="button" className="quick-add-close" aria-label="Close" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>
          {body}
        </div>
      )}
    </>
  )
}
