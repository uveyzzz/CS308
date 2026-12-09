import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '../cart/cartContext'
import './cart-feedback.css'

const SHOW_FOR_MS = 3500

/**
 * The "added to cart" notification (SCRUM-55): photo, name and variant of what was just added,
 * in the corner of the screen. Works for every add, from the product page and from the quick add
 * on product cards, because the cart reports each add. Closes by itself after a few seconds.
 */
export default function CartToast() {
  const { notice, dismissNotice } = useCart()

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(dismissNotice, SHOW_FOR_MS)
    return () => clearTimeout(timer)
    // Only a new notice starts the timer again, not every change of the cart.
  }, [notice, dismissNotice])

  if (!notice) return null
  const { item, added, stock, tone, message } = notice

  let title = 'Added to cart'
  let detail = `${item.size} / ${item.color} × ${added}`
  if (tone === 'warn') {
    title = 'Already in your cart'
    detail = `${item.size} / ${item.color}: all ${stock} in stock are in your cart`
  } else if (tone === 'error') {
    title = 'Not added'
    detail = message
  }

  return (
    // key: each add plays the entry animation again.
    <div key={notice.id} className={`cart-toast cart-toast-${tone}`} role="status" aria-live="polite">
      {item.image && <img className="cart-toast-image" src={item.image} alt="" />}
      <div className="cart-toast-text">
        <strong>{title}</strong>
        <span className="cart-toast-name">{item.name}</span>
        <span className="cart-toast-detail">{detail}</span>
      </div>
      <div className="cart-toast-actions">
        {tone !== 'error' && (
          <Link to="/cart" className="cart-toast-link" onClick={dismissNotice}>
            View cart
          </Link>
        )}
        <button type="button" className="cart-toast-close" aria-label="Close notification" onClick={dismissNotice}>
          ×
        </button>
      </div>
    </div>
  )
}
