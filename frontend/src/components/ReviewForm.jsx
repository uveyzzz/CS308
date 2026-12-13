import { useEffect, useId, useState } from 'react'
import { addReviewComment, fetchMyReview, postReview } from '../api/reviews'

export const MAX_COMMENT_LENGTH = 2000
const STARS = [1, 2, 3, 4, 5]

const MESSAGES = {
  thanks: 'Thank you for your rating! You can also add a comment below.',
  thanksWithComment: 'Thank you! Your comment will be visible after review and approval.',
  notDelivered: 'You can review this product after it has been delivered to you',
  alreadyReviewed: 'You have already reviewed this product',
  ratingRequired: 'Please choose a rating from 1 to 5 stars',
  commentRequired: 'Please write a comment',
}

/**
 * The review form of the product page (SCRUM-42, requirement 5). Rating and comment are separate
 * steps (SCRUM-58): a customer can rate first and comment later, or do both at once.
 *
 * Which form shows depends on the customer's own review, loaded when the page opens:
 * - none yet: stars and an optional comment
 * - a rating without a comment (or with a rejected one): a form to add a comment
 * - a comment waiting for approval, or approved: a note that stays on the page
 *
 * onPosted gets a new review, onCommented a review that got its comment. A short notification
 * in the corner confirms each step.
 */
export default function ReviewForm({ productId, onPosted, onCommented }) {
  const commentId = useId()
  // null while loading, then the customer's own review ('none' if there is none).
  const [own, setOwn] = useState(null)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [toast, setToast] = useState(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchMyReview(productId)
      .then((review) => !cancelled && setOwn(review ?? 'none'))
      // If it cannot be loaded, show the normal form; the backend still refuses a second review.
      .catch(() => !cancelled && setOwn('none'))
    return () => {
      cancelled = true
    }
  }, [productId])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  function reset() {
    setFormError(null)
    setFieldErrors({})
  }

  async function handleRate(event) {
    event.preventDefault()
    reset()
    if (rating === 0) {
      setFieldErrors({ rating: MESSAGES.ratingRequired })
      return
    }
    setSubmitting(true)
    const text = comment.trim()
    try {
      const review = await postReview(productId, { rating, comment: text === '' ? null : text })
      setOwn(review)
      setComment('')
      setToast({
        title: 'Rating saved',
        text: text === '' ? MESSAGES.thanks : MESSAGES.thanksWithComment,
      })
      onPosted?.({ ...review, submittedComment: text === '' ? null : text })
    } catch (err) {
      if (err.status === 403) setFormError(MESSAGES.notDelivered)
      else if (err.status === 409) {
        // Rated already (in another tab, for example): show what is saved.
        setToast({ title: 'Already reviewed', text: MESSAGES.alreadyReviewed })
        fetchMyReview(productId)
          .then((review) => setOwn(review ?? 'none'))
          .catch(() => {})
      } else if (err.status === 400 && Object.keys(err.fieldErrors ?? {}).length > 0) setFieldErrors(err.fieldErrors)
      else setFormError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleComment(event) {
    event.preventDefault()
    reset()
    const text = comment.trim()
    if (text === '') {
      setFieldErrors({ comment: MESSAGES.commentRequired })
      return
    }
    setSubmitting(true)
    try {
      const review = await addReviewComment(productId, text)
      setOwn(review)
      setComment('')
      setToast({ title: 'Comment submitted', text: MESSAGES.thanksWithComment })
      onCommented?.(review)
    } catch (err) {
      if (err.status === 409) {
        setToast({ title: 'Already commented', text: err.message })
        fetchMyReview(productId)
          .then((review) => setOwn(review ?? 'none'))
          .catch(() => {})
      } else if (err.status === 400 && Object.keys(err.fieldErrors ?? {}).length > 0) setFieldErrors(err.fieldErrors)
      else setFormError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  if (own === null) return null

  const status = own === 'none' ? null : own.commentStatus
  const canComment = own !== 'none' && (status == null || status === 'NONE' || status === 'REJECTED')

  const commentField = (label) => (
    <div className="form-field">
      <label htmlFor={commentId}>{label}</label>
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
  )

  const errorLine = formError && (
    <p role="alert" className="form-error">
      {formError}
    </p>
  )

  let body
  if (own === 'none') {
    body = (
      <form className="review-form" onSubmit={handleRate} noValidate>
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

        {commentField('Comment (optional)')}
        {errorLine}

        <button type="submit" className="primary-button" disabled={submitting}>
          {submitting ? 'Sending…' : 'Submit review'}
        </button>
      </form>
    )
  } else if (canComment) {
    body = (
      <form className="review-form" onSubmit={handleComment} noValidate>
        <h3>Add a comment</h3>
        <p className="review-form-note">
          You rated this product {own.rating} out of 5.
          {status === 'REJECTED' && ' Your previous comment was not approved; you can write a new one.'}
        </p>
        {commentField('Your comment')}
        {errorLine}
        <button type="submit" className="primary-button" disabled={submitting}>
          {submitting ? 'Sending…' : 'Submit comment'}
        </button>
      </form>
    )
  } else {
    // A note that stays, styled apart from the comments so it is not read as one.
    body = (
      <div className="review-form-done" role="status">
        <strong>{status === 'APPROVED' ? 'You reviewed this product' : 'Comment waiting for approval'}</strong>
        <span>
          {status === 'APPROVED'
            ? `Your rating (${own.rating} out of 5) and comment are shown below. Thank you!`
            : `You rated this product ${own.rating} out of 5. Your comment will be visible after a product manager approves it.`}
        </span>
      </div>
    )
  }

  return (
    <>
      {body}
      {toast && (
        <div className="review-toast" role="status" aria-live="polite">
          <div className="review-toast-text">
            <strong>{toast.title}</strong>
            <span>{toast.text}</span>
          </div>
          <button type="button" className="review-toast-close" aria-label="Close notification" onClick={() => setToast(null)}>
            ×
          </button>
        </div>
      )}
    </>
  )
}
