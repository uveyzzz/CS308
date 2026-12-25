import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addToWishlist, fetchWishlist, removeFromWishlist } from '../api/wishlist'
import { useAuth } from '../auth/authContext'
import { WishlistContext } from './wishlistContext'

const NOTHING_SAVED = new Set()

/**
 * Remembers which products the logged-in customer saved (SCRUM-64), so every heart on the page
 * shows the same state. Only the ids are kept here; the wishlist page loads the products itself,
 * so their prices are always current.
 *
 * - ready: the saved products are known, so a heart can be clicked
 * - has(productId): is it saved
 * - toggle(productId): saves or removes it; rejects if the backend did not accept the change
 * - loadProducts(): the saved products from the backend
 */
export default function WishlistProvider({ children }) {
  const { user } = useAuth()
  const customerId = user?.role === 'CUSTOMER' ? user.id : null

  // Tagged with its owner, so another customer never sees it, even for a moment.
  const [saved, setSaved] = useState({ customerId: null, ids: NOTHING_SAVED })
  // Changes on their way to the backend: product id -> promise.
  const pending = useRef(new Map())

  const ready = customerId !== null && saved.customerId === customerId
  const ids = ready ? saved.ids : NOTHING_SAVED

  useEffect(() => {
    if (customerId === null) return undefined
    let cancelled = false
    // If the list cannot be loaded the hearts start empty; saving a product twice does no harm.
    fetchWishlist()
      .catch(() => [])
      .then((products) => {
        if (cancelled) return
        // Keep what is there if the wishlist page was faster: the customer may have changed it since.
        setSaved((current) =>
          current.customerId === customerId ? current : { customerId, ids: new Set(products.map((p) => p.id)) },
        )
      })
    return () => {
      cancelled = true
      // Logged out: the next login loads the list again.
      setSaved({ customerId: null, ids: NOTHING_SAVED })
    }
  }, [customerId])

  const toggle = useCallback(
    async (productId) => {
      // One change per product at a time, so a double click cannot send both an add and a remove.
      if (!ready || pending.current.has(productId)) return
      const adding = !ids.has(productId)

      function show(isSaved) {
        setSaved((current) => {
          if (current.customerId !== customerId) return current
          const next = new Set(current.ids)
          if (isSaved) next.add(productId)
          else next.delete(productId)
          return { customerId, ids: next }
        })
      }

      // The heart changes at once and goes back if the backend refuses.
      show(adding)
      const request = adding ? addToWishlist(productId) : removeFromWishlist(productId)
      pending.current.set(productId, request)
      try {
        await request
      } catch (error) {
        show(!adding)
        throw error
      } finally {
        pending.current.delete(productId)
      }
    },
    [customerId, ready, ids],
  )

  const loadProducts = useCallback(async () => {
    // A heart clicked just before opening the page must be on the list.
    await Promise.allSettled(pending.current.values())
    const products = await fetchWishlist()
    setSaved({ customerId, ids: new Set(products.map((p) => p.id)) })
    return products
  }, [customerId])

  const value = useMemo(
    () => ({ ready, has: (productId) => ids.has(productId), toggle, loadProducts }),
    [ready, ids, toggle, loadProducts],
  )

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}
