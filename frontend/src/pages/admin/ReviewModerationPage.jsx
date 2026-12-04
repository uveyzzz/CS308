import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { decideComment, fetchPendingComments } from '../../api/reviews'

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const DECIDED_MESSAGE = { APPROVED: 'Comment approved.', REJECTED: 'Comment rejected.' }

/**
 * Pending comments for product managers to approve or reject (SCRUM-43, requirement 5).
 * An approved comment then shows on the product page; a rejected one never does.
 * The rating counts either way.
 */
export default function ReviewModerationPage() {
  const [params, setParams] = useSearchParams()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [state, setState] = useState({ page: null, items: [], totalPages: 1, error: null })
  const [busyId, setBusyId] = useState(null)
  const [notice, setNotice] = useState(null)
  // Bumped to load the same page again, e.g. after another manager got there first.
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchPendingComments(page)
      .then((data) => {
        if (cancelled) return
        const content = data.content ?? []
        // The last comment of the last page was decided: show the page before it.
        if (content.length === 0 && page > 1) {
          setParams({ page: String(page - 1) })
          return
        }
        setState({ page, items: content, totalPages: data.totalPages ?? 1, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ page, items: [], totalPages: 1, error })
      })
    return () => {
      cancelled = true
    }
  }, [page, reloadCount, setParams])

  const loading = state.page !== page
  const { items, totalPages, error } = state

  async function decide(review, decision) {
    setBusyId(review.id)
    setNotice(null)
    try {
      await decideComment(review.id, decision)
      setNotice({ kind: 'success', text: DECIDED_MESSAGE[decision] })
      // The decided comment leaves the queue right away. When the page runs empty and there
      // are more pages, load again so the next comments move up.
      setState((current) => ({ ...current, items: current.items.filter((item) => item.id !== review.id) }))
      if (items.length === 1 && totalPages > 1) setReloadCount((count) => count + 1)
    } catch (err) {
      if (err.status === 409) {
        setNotice({
          kind: 'error',
          text: 'Another product manager already decided on this comment. The list has been refreshed.',
        })
        setReloadCount((count) => count + 1)
      } else {
        setNotice({ kind: 'error', text: `Could not save the decision: ${err.message}` })
      }
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="moderation">
      <p className="admin-intro">
        Ratings count right away. Comments show on the product page only after you approve them.
      </p>

      <div aria-live="polite">
        {notice && (
          <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`notice notice-${notice.kind}`}>
            {notice.text}
          </p>
        )}
      </div>

      {loading && <p role="status">Loading comments…</p>}
      {!loading && error && (
        <p role="alert" className="form-error">
          Could not load the comments: {error.message}
        </p>
      )}
      {!loading && !error && items.length === 0 && (
        <p className="empty-state">No comments waiting for approval.</p>
      )}

      {!loading && items.length > 0 && (
        <ul className="moderation-list">
          {items.map((review) => (
            <li key={review.id}>
              <article className="moderation-item" aria-label={`Comment on ${review.productName}`}>
                <header className="moderation-meta">
                  <Link to={`/product/${review.productSlug}`} className="moderation-product">
                    {review.productName}
                  </Link>
                  <span className="stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
                    {'★'.repeat(review.rating)}
                    <span className="stars-empty">{'★'.repeat(5 - review.rating)}</span>
                  </span>
                </header>
                <blockquote className="moderation-comment">{review.comment}</blockquote>
                <footer className="moderation-footer">
                  <span>
                    {review.authorFullName} · <time dateTime={review.createdAt}>{DATE_FORMAT.format(new Date(review.createdAt))}</time>
                  </span>
                  <span className="moderation-actions">
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={busyId !== null}
                      onClick={() => decide(review, 'REJECTED')}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="button"
                      disabled={busyId !== null}
                      onClick={() => decide(review, 'APPROVED')}
                    >
                      Approve
                    </button>
                  </span>
                </footer>
              </article>
            </li>
          ))}
        </ul>
      )}

      {!loading && totalPages > 1 && (
        <nav className="pagination" aria-label="Pagination">
          <button type="button" disabled={page <= 1} onClick={() => setParams({ page: String(page - 1) })}>
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button type="button" disabled={page >= totalPages} onClick={() => setParams({ page: String(page + 1) })}>
            Next
          </button>
        </nav>
      )}
    </div>
  )
}
