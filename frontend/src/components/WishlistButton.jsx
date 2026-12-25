import { useContext, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AuthContext } from '../auth/authContext'
import { WishlistContext } from '../wishlist/wishlistContext'
import './wishlist.css'

const SHOW_ERROR_FOR_MS = 3500

/**
 * The heart on a product card and on the product page (SCRUM-64). Filled means the product is in
 * the customer's wishlist. Guests are sent to the login page and come back here afterwards; staff
 * have no wishlist, so they see no heart.
 *
 * Shown only inside the store's WishlistProvider, like QuickAdd and the cart.
 */
export default function WishlistButton({ product, className = '' }) {
  const wishlist = useContext(WishlistContext)
  const auth = useContext(AuthContext)
  const navigate = useNavigate()
  const location = useLocation()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!failed) return undefined
    const timer = setTimeout(() => setFailed(false), SHOW_ERROR_FOR_MS)
    return () => clearTimeout(timer)
  }, [failed])

  if (!wishlist || !auth) return null
  const { user, loading } = auth
  if (user && user.role !== 'CUSTOMER') return null

  const saved = wishlist.has(product.id)

  async function handleClick() {
    if (!user) {
      navigate('/login', { state: { from: location.pathname + location.search } })
      return
    }
    setFailed(false)
    try {
      await wishlist.toggle(product.id)
    } catch {
      setFailed(true)
    }
  }

  return (
    <div className={`wishlist ${className}`}>
      <button
        type="button"
        className="wishlist-button"
        aria-label={`Save ${product.name} to wishlist`}
        aria-pressed={saved}
        disabled={loading || (user !== null && !wishlist.ready)}
        onClick={handleClick}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M12 20.5S3.5 15.4 3.5 9.3A4.8 4.8 0 0 1 12 6.3a4.8 4.8 0 0 1 8.5 3c0 6.1-8.5 11.2-8.5 11.2z"
            fill={saved ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {failed && (
        <p className="wishlist-error" role="alert">
          Wishlist not updated. Try again.
        </p>
      )}
    </div>
  )
}
