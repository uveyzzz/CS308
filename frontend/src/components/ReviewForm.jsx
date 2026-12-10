<<<<<<< HEAD
import { useEffect, useId, useState } from 'react'
import { postReview } from '../api/reviews'
=======
return (
    <>
      {!done && (
        <form className="review-form" onSubmit={handleSubmit} noValidate>
          <h3>Write a review</h3>
>>>>>>> b1f0995 (old text message is removed)

          <fieldset className="review-form-rating" aria-describedby={fieldErrors.rating ? 'review-rating-error' : undefined}>
            <legend>Your rating</legend>
            {STARS.map((value) => (
              <label key={value} className={value <= rating ? 'is-on' : undefined}>
                <input
                  type="radio"
                  name="rating"
                  value={value}
                  checked={rating === value}
                  onChange={() => setRating(value)}
                />
                <span aria-hidden="true">★</span>
                <span className="visually-hidden">{value === 1 ? '1 star' : `${value} stars`}</span>
              </label>
            ))}
          </fieldset>
          {fieldErrors.rating && (
            <p id="review-rating-error" className="form-error">
              {fieldErrors.rating}
            </p>
          )}

<<<<<<< HEAD
const MESSAGES = {
  thanks: 'Thank you for your rating!',
  thanksWithComment: 'Thank you! Your comment will appear after approval.',
  notDelivered: 'You can review this product after it has been delivered to you',
  alreadyReviewed: 'You have already reviewed this product',
  ratingRequired: 'Please choose a rating from 1 to 5 stars',
}

/**
- Rating form of the reviews section (SCRUM-42, requirement 5): 1 to 5 stars and an optional
- comment. onPosted gets the saved review. After a 201 or a 409 the form is replaced by a
- message, because a customer can review a product only once.
 */
export default function ReviewForm({ productId, onPosted }) {
  const commentId = useId()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [done, setDone] = useState(null) // hides the form once reviewed (201 or 409)
  const [toast, setToast] = useState(null) // bottom-right corner notification message
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)
    if (rating === 0) {
      setFieldErrors({ rating: MESSAGES.ratingRequired })
      return
    }
    setFieldErrors({})
    setSubmitting(true)
    const text = comment.trim()
    try {
      const review = await postReview(productId, { rating, comment: text === '' ? null : text })
      const successMessage = text === '' ? MESSAGES.thanks : MESSAGES.thanksWithComment
      setDone(successMessage)
      setToast(successMessage)
      onPosted?.(review)
    } catch (err) {
      if (err.status === 403) setFormError(MESSAGES.notDelivered)
      else if (err.status === 409) {
        setDone(MESSAGES.alreadyReviewed)
        setToast(MESSAGES.alreadyReviewed)
      } else if (err.status === 400 && Object.keys(err.fieldErrors ?? {}).length > 0) setFieldErrors(err.fieldErrors)
      else setFormError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      {done ? (
        <p role="status" className="review-form-done">
          {done}
        </p>
      ) : (
        <form className="review-form" onSubmit={handleSubmit} noValidate>
          <h3>Write a review</h3>

          <fieldset className="review-form-rating" aria-describedby={fieldErrors.rating ? 'review-rating-error' : undefined}>
            <legend>Your rating</legend>
            {STARS.map((value) => (
              <label key={value} className={value <= rating ? 'is-on' : undefined}>
                <input
                  type="radio"
                  name="rating"
                  value={value}
                  checked={rating === value}
                  onChange={() => setRating(value)}
                />
                <span aria-hidden="true">★</span>
                <span className="visually-hidden">{value === 1 ? '1 star' : `${value} stars`}</span>
              </label>
            ))}
          </fieldset>
          {fieldErrors.rating && (
            <p id="review-rating-error" className="form-error">
              {fieldErrors.rating}
            </p>
          )}

=======
>>>>>>> b1f0995 (old text message is removed)
          <div className="form-field">
            <label htmlFor={commentId}>Comment (optional)</label>
            <textarea
              id={commentId}
              rows={4}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              aria-invalid={fieldErrors.comment ? 'true' : undefined}
              aria-describedby={fieldErrors.comment ? `${commentId}-error` : undefined}
            />
            <p className="review-form-count">
              {comment.length} / {MAX_COMMENT_LENGTH}
            </p>
            {fieldErrors.comment && (
              <p id={`${commentId}-error`} className="form-error">
                {fieldErrors.comment}
              </p>
            )}
          </div>

          {formError && (
            <p role="alert" className="form-error">
              {formError}
            </p>
          )}

          <button type="submit" className="primary-button" disabled={submitting}>
            {submitting ? 'Sending…' : 'Submit review'}
          </button>
        </form>
      )}

      {toast && (
        <div className="review-toast" role="status" aria-live="polite">
          <div className="review-toast-text">
            <strong>Review submitted</strong>
            <span>{toast}</span>
          </div>
          <button
            type="button"
            className="review-toast-close"
            aria-label="Close notification"
            onClick={() => setToast(null)}
          >
            ×
          </button>
        </div>
      )}
    </>
<<<<<<< HEAD
  )
}
=======
  )
>>>>>>> b1f0995 (old text message is removed)
