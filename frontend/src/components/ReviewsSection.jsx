import { useEffect, useState } from 'react'
import { fetchProductReviews } from '../api/reviews'
import './reviews.css'

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** Five stars with the first `filled` coloured in. The label is what a screen reader says. */
function Stars({ filled, label }) {
  return (
    <span className="review-stars" role="img" aria-label={label}>
      {'★'.repeat(filled)}
      <span className="review-stars-empty">{'★'.repeat(5 - filled)}</span>
    </span>
  )
}

/**
 * Ratings and comments on the product page (SCRUM-41, requirement 5). The average and the number
 * of ratings come with the product; the reviews are loaded a page at a time. Every rating is
 * listed, but its comment shows only after a product manager approved it.
 */
export default function ReviewsSection({ productId, rating, ratingCount }) {
  const [reviews, setReviews] = useState([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetchProductReviews(productId, page)
      .then((data) => {
        if (cancelled) return
        const content = data.content ?? []
        // The first page starts the list; "Show more reviews" adds each next page below it.
        setReviews((current) => (page === 0 ? content : [...current, ...content]))
        setTotalPages(data.totalPages ?? 0)
        setStatus('ok')
      })
      .catch((err) => {
        if (cancelled) return
        setError(err.message)
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [productId, page])

  function showMore() {
    setStatus('loading')
    setPage(page + 1)
  }

  const average = Number(rating ?? 0)

  return (
    <section className="product-reviews" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading">Reviews</h2>

      {ratingCount > 0 ? (
        <p className="reviews-summary">
          <span className="reviews-average">{average.toFixed(1)}</span>
          <Stars filled={Math.round(average)} label={`Average rating ${average.toFixed(1)} out of 5`} />
          <span className="reviews-count">{ratingCount === 1 ? '1 rating' : `${ratingCount} ratings`}</span>
        </p>
      ) : (
        <p className="reviews-empty">No reviews yet.</p>
      )}

      {status === 'error' && (
        <p role="alert" className="form-error">
          Could not load the reviews: {error}
        </p>
      )}
      {status === 'loading' && reviews.length === 0 && ratingCount > 0 && <p>Loading reviews…</p>}

      {reviews.length > 0 && (
        <ul className="review-list" aria-label="Customer reviews">
          {reviews.map((review) => (
            <li key={review.id} className="review-item">
              <div className="review-meta">
                <Stars filled={review.rating} label={`${review.rating} out of 5 stars`} />
                <span className="review-author">{review.authorName}</span>
                <time dateTime={review.createdAt}>{DATE_FORMAT.format(new Date(review.createdAt))}</time>
              </div>
              {review.comment && <p className="review-comment">{review.comment}</p>}
            </li>
          ))}
        </ul>
      )}

      {page + 1 < totalPages && (
        <button type="button" className="reviews-more" disabled={status === 'loading'} onClick={showMore}>
          Show more reviews
        </button>
      )}
    </section>
  )
}
