import { apiFetch } from './client'

// The logged-in customer's wishlist (SCRUM-64).

/** The saved products, last added first, in the same shape as the product listings. */
export function fetchWishlist() {
  return apiFetch('/api/wishlist')
}

export function addToWishlist(productId) {
  return apiFetch(`/api/wishlist/${productId}`, { method: 'PUT' })
}

export function removeFromWishlist(productId) {
  return apiFetch(`/api/wishlist/${productId}`, { method: 'DELETE' })
}
