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
