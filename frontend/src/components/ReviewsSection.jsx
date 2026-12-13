import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { fetchProductReviews } from '../api/reviews'
import { useAuth } from '../auth/authContext'
import ReviewForm from './ReviewForm'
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

/** "Ada Lovelace" -> "Ada L.", the same short name the backend sends for other reviews. */
function shortName(fullName = '') {
  const [first = '', ...rest] = fullName.trim().split(/\s+/)
  return rest.length > 0 ? `${first} ${rest[rest.length - 1][0]}.` : first
}

/**
- Ratings and comments on the product page (SCRUM-41, requirement 5). The average and the number
- of ratings come with the product; the reviews are loaded a page at a time. Every rating is
- listed, but its comment shows only after a product manager approved it. A logged-in customer
- can add their own rating (SCRUM-42): it shows in the list and the average right away.
 */
export default function ReviewsSection({ productId, rating, ratingCount }) {
  const [reviews, setReviews] = useState([])
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState(null)
  const [summary, setSummary] = useState({ average: Number(rating ?? 0), count: ratingCount })
  const { user, loading: authLoading } = useAuth()
  const location = useLocation()

  useEffect(() => {
    let cancelled = false
    fetchProductReviews(productId, page)
      .then((data) => {
        if (cancelled) return
        const content = data.content ?? []
        setReviews((current) => {
          if (page === 0) return content
          const known = new Set(current.map((review) => review.id))
          return [...current, ...content.filter((review) => !known.has(review.id))]
        })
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

  /** The customer's own rating joins the list and the average without reloading the page. */
  function handlePosted(review) {
    const pendingComment = review.submittedComment ?? review.comment ?? null
    setSummary(({ average, count }) => ({
      average: (average * count + review.rating) / (count + 1),
      count: count + 1,
    }))
    setReviews((current) => [
      {
        id: review.id,
        rating: review.rating,
        comment: pendingComment,
        isPending: Boolean(pendingComment),
        authorName: shortName(user?.fullName),
        createdAt: review.createdAt,
      },
      ...current,
    ])
  }
  /** A comment added later to the customer's own rating (SCRUM-58): shown on their row as pending. */
  function handleCommented(review) {
    setReviews((current) =>
      current.map((item) => (item.id === review.id ? { ...item, comment: review.comment, isPending: true } : item)),
    )
  }


  const { average, count: ratingTotal } = summary

  return (
    <section className="product-reviews" aria-labelledby="reviews-heading">
      <h2 id="reviews-heading">Reviews</h2>

      {ratingTotal > 0 ? (
        <p className="reviews-summary">
          <span className="reviews-average">{average.toFixed(1)}</span>
          <Stars filled={Math.round(average)} label={`Average rating ${average.toFixed(1)} out of 5`} />
          <span className="reviews-count">{ratingTotal === 1 ? '1 rating' : `${ratingTotal} ratings`}</span>
        </p>
      ) : (
        <p className="reviews-empty">No reviews yet.</p>
      )}

      {status === 'error' && (
        <p role="alert" className="form-error">
          Could not load the reviews: {error}
        </p>
      )}
      {status === 'loading' && reviews.length === 0 && ratingTotal > 0 && <p>Loading reviews…</p>}

      {reviews.length > 0 && (
        <ul className="review-list" aria-label="Customer reviews">
          {reviews.map((review) => (
            <li key={review.id} className={`review-item${review.isPending ? ' is-pending' : ''}`}>
              <div className="review-meta">
                <Stars filled={review.rating} label={`${review.rating} out of 5 stars`} />
                <span className="review-author">{review.authorName}</span>
                <time dateTime={review.createdAt}>{DATE_FORMAT.format(new Date(review.createdAt))}</time>
                {review.isPending && <span className="review-pending-badge">Pending approval</span>}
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

      {!authLoading && !user && (
        <p className="review-login-hint">
          <Link to="/login" state={{ from: location.pathname }}>
            Log in to review
          </Link>
        </p>
      )}
      {user?.role === 'CUSTOMER' && <ReviewForm productId={productId} onPosted={handlePosted} onCommented={handleCommented} />}
    </section>
  )
}