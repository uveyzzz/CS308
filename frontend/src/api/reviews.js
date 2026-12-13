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

/**
 * Rates a product and optionally comments on it (SCRUM-42). Customers only.
 * rating is 1 to 5, comment is optional (max 2000 characters).
 * 201: { id, productId, rating, comment, commentStatus: 'PENDING' | ..., createdAt }
 * 400: fieldErrors { rating, comment } - 403: no delivered order - 409: already reviewed.
 */
export function postReview(productId, { rating, comment }) {
  return apiFetch(`/api/products/${productId}/reviews`, { method: 'POST', body: { rating, comment } })
}

/**
 * The logged-in customer's own review of the product, or null if they have not rated it yet.
 * Same shape as postReview's answer. The product page uses it to show the right form.
 */
export function fetchMyReview(productId) {
  return apiFetch(`/api/products/${productId}/reviews/mine`)
}

/**
 * Adds a comment to a rating given earlier (requirement 5: rating and comment are separate steps).
 * Allowed when the rating has no comment yet, or its comment was rejected. Waits for approval.
 * 200: the review - 400: fieldErrors { comment } - 404: not rated yet - 409: already commented.
 */
export function addReviewComment(productId, comment) {
  return apiFetch(`/api/products/${productId}/reviews/mine/comment`, { method: 'PUT', body: { comment } })
}
