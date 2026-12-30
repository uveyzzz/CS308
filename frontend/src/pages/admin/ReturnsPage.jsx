import { useEffect, useState } from 'react'
import { changeReturnStatus, fetchReturns } from '../../api/sales'
import { formatPrice } from '../../utils/money'

// It opens on the returns that still wait for the sales manager.
const FILTERS = [
  { key: 'open', label: 'Open', open: true },
  { key: 'finished', label: 'Finished', open: false },
  { key: 'all', label: 'All', open: undefined },
]

const STATUS_LABELS = {
  REQUESTED: 'Requested',
  APPROVED: 'Waiting for the product',
  REJECTED: 'Rejected',
  REFUNDED: 'Refunded',
}

// The steps each status can take, the same rule as ReturnStatus on the backend.
const STEPS = {
  REQUESTED: [
    { status: 'APPROVED', label: 'Approve' },
    { status: 'REJECTED', label: 'Reject' },
  ],
  APPROVED: [{ status: 'REFUNDED', label: 'Product received, refund' }],
}

const RESULTS = { APPROVED: 'approved', REJECTED: 'rejected', REFUNDED: 'refunded' }

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * The Returns tab of sales management (SCRUM-66, requirement 16). A return takes two steps:
 * approve or reject the request, and refund it once the product is back in the store. Only the
 * second step moves stock and money.
 */
export default function ReturnsPage() {
  const [filter, setFilter] = useState('open')
  const [page, setPage] = useState(0)
  // Raised after every step, so the list is loaded again.
  const [reloads, setReloads] = useState(0)
  const [state, setState] = useState({ key: null, rows: [], totalPages: 1, error: null })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const { open } = FILTERS.find((f) => f.key === filter)
  const key = `${filter}:${page}:${reloads}`

  useEffect(() => {
    let cancelled = false
    fetchReturns({ open, page })
      .then((data) => {
        if (cancelled) return
        const rows = data.content ?? []
        // The last row of a page can leave the list once it is finished; show the page before instead.
        if (rows.length === 0 && page > 0) {
          setPage(page - 1)
          return
        }
        setState({ key, rows, totalPages: data.totalPages ?? 1, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ key, rows: [], totalPages: 1, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [key, open, page])

  function changeFilter(next) {
    setFilter(next)
    setPage(0)
    setNotice(null)
  }

  async function move(row, status) {
    setBusy(true)
    setNotice(null)
    try {
      await changeReturnStatus(row.returnId, status)
      const amount = status === 'REFUNDED' ? `: ${formatPrice(row.refundAmount)}` : ''
      setNotice({ kind: 'success', text: `Return #${row.returnId} was ${RESULTS[status]}${amount}.` })
    } catch (error) {
      setNotice({ kind: 'error', text: `Return #${row.returnId} could not be updated: ${error.message}` })
    } finally {
      setBusy(false)
      // Reload either way: after a 409 another manager has probably changed the return already.
      setReloads((n) => n + 1)
    }
  }

  const loading = state.key !== key
  const { rows, totalPages, error } = state

  return (
    <div className="returns">
      <div className="admin-toolbar">
        <p className="admin-intro">Oldest requests first. Refund a return only when the product is back in the store.</p>
        <div className="filter-group" role="group" aria-label="Show returns">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => changeFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite">
        {notice && (
          <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`notice notice-${notice.kind}`}>
            {notice.text}
          </p>
        )}
      </div>

      {error && (
        <p className="form-error" role="alert">
          Could not load returns: {error}
        </p>
      )}
      {loading && rows.length === 0 && !error && <p>Loading returns…</p>}
      {!loading && !error && rows.length === 0 && <p className="empty-state">No returns to show.</p>}

      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="admin-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Return</th>
                <th scope="col">Order</th>
                <th scope="col">Customer</th>
                <th scope="col">Product</th>
                <th scope="col">Reason</th>
                <th scope="col" className="num">Refund</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.returnId} aria-label={`Return #${row.returnId}`}>
                  <td>
                    <span>#{row.returnId}</span>
                    <span className="cell-sub nowrap">{DATE_FORMAT.format(new Date(row.requestedAt))}</span>
                  </td>
                  <td>
                    <span>#{row.orderId}</span>
                    <span className="cell-sub nowrap">bought {DATE_FORMAT.format(new Date(row.orderedAt))}</span>
                  </td>
                  <td>
                    <span>{row.customerName}</span>
                    <span className="cell-sub">{row.customerEmail}</span>
                  </td>
                  <td>
                    <span>
                      {row.productName} × {row.quantity}
                    </span>
                    <span className="cell-sub">{row.variantLabel}</span>
                  </td>
                  <td>{row.reason ?? '-'}</td>
                  <td className="num">{formatPrice(row.refundAmount)}</td>
                  <td>
                    <span className={`status status--${row.status.toLowerCase()}`}>
                      {STATUS_LABELS[row.status] ?? row.status}
                    </span>
                  </td>
                  <td>
                    <div className="return-actions">
                      {(STEPS[row.status] ?? []).map((step) => (
                        <button
                          key={step.status}
                          type="button"
                          className="action-button"
                          aria-label={`${step.label}: return #${row.returnId}`}
                          disabled={busy || loading}
                          onClick={() => move(row, step.status)}
                        >
                          {step.label}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="admin-pagination" aria-label="Return pages">
          <button type="button" disabled={loading || page <= 0} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            Page {page + 1} of {totalPages}
          </span>
          <button type="button" disabled={loading || page >= totalPages - 1} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </div>
  )
}
