import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import { useWishlist } from '../wishlist/wishlistContext'
import './orders.css'
import './products.css'

/**
 * The products a customer saved, last added first (SCRUM-64). Loaded every time the page opens,
 * so prices and stock are current. A product whose heart is cleared leaves the page at once.
 */
export default function WishlistPage() {
  const { has, loadProducts } = useWishlist()
  const [state, setState] = useState({ status: 'loading', products: [], error: null })

  useEffect(() => {
    let cancelled = false
    loadProducts()
      .then((products) => {
        if (!cancelled) setState({ status: 'ok', products, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ status: 'error', products: [], error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [loadProducts])

  const products = state.products.filter((product) => has(product.id))

  return (
    <section>
      <h1>Wishlist</h1>

      {state.status === 'loading' && <p role="status">Loading your wishlist…</p>}
      {state.status === 'error' && (
        <p className="form-error" role="alert">
          Could not load your wishlist: {state.error}
        </p>
      )}

      {state.status === 'ok' && products.length === 0 && (
        <div className="orders-empty">
          <p>Your wishlist is empty. Click the heart on a product to save it here.</p>
          <Link to="/products" className="primary-button">
            Browse products
          </Link>
        </div>
      )}

      {products.length > 0 && (
        <div className="product-grid">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  )
}
