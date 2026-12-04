import { apiFetch } from './client'

export const MODERATION_PAGE_SIZE = 20

/**
 * Comments waiting for a product manager's decision, oldest first (SCRUM-34).
 * The UI counts pages from 1, Spring counts from 0.
 * Item: { id, productId, productName, productSlug, rating, comment, commentStatus, authorFullName, createdAt }
 * Response: { content: [...], totalPages }
 */
export function fetchPendingComments(page = 1, size = MODERATION_PAGE_SIZE) {
  return apiFetch(`/api/admin/products/reviews?page=${page - 1}&size=${size}`)
}

/** decision is 'APPROVED' or 'REJECTED'. A comment that was already decided answers 409. */
export function decideComment(reviewId, decision) {
  return apiFetch(`/api/admin/products/reviews/${reviewId}`, { method: 'PATCH', body: { decision } })
}

export const PRODUCT_REVIEWS_PAGE_SIZE = 5

/**
 * The reviews on a product page, newest first (SCRUM-41). Anyone can read them, no login needed.
 * Item: { id, rating, comment, authorName, createdAt }. comment is null until a product manager
 * approves it, so a review can be a rating only. Here page starts at 0, like Spring.
 */
export function fetchProductReviews(productId, page = 0, size = PRODUCT_REVIEWS_PAGE_SIZE) {
  return apiFetch(`/api/products/${productId}/reviews?page=${page}&size=${size}`)
}
