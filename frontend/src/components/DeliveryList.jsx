import { useEffect, useState } from 'react'
import { changeOrderStatus, fetchDeliveries } from '../api/deliveries'
import { formatPrice } from '../utils/money'

// Which deliveries the list shows. It opens on the work that is still waiting.
const FILTERS = [
  { key: 'open', label: 'Not delivered yet', completed: false },
  { key: 'delivered', label: 'Delivered', completed: true },
  { key: 'all', label: 'All', completed: undefined },
]

const STATUS_LABELS = { PROCESSING: 'Processing', IN_TRANSIT: 'In transit', DELIVERED: 'Delivered' }

// The one step each status can take, the same rule as the backend. A delivered order has none.
const NEXT_STEP = {
  PROCESSING: { status: 'IN_TRANSIT', label: 'Mark in transit' },
  IN_TRANSIT: { status: 'DELIVERED', label: 'Mark delivered' },
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' })

/** The delivery list of requirement 12, oldest order first, with a button for each order's next status. */
export default function DeliveryList() {
  const [filter, setFilter] = useState('open')
  const [page, setPage] = useState(0)
  // Raised after every status change, so the list is loaded again.
  const [reloads, setReloads] = useState(0)
  const [state, setState] = useState({ key: null, rows: [], totalPages: 1, error: null })
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)

  const { completed } = FILTERS.find((f) => f.key === filter)
  const key = `${filter}:${page}:${reloads}`

  useEffect(() => {
    let cancelled = false
    fetchDeliveries({ completed, page })
      .then((data) => {
        if (cancelled) return
        const rows = data.content ?? []
        // The last row of a page can leave the list once it is delivered; show the page before instead.
        if (rows.length === 0 && page > 0) {
          setPage(page - 1)
          return
        }
        setState({ key, rows, totalPages: data.totalPages ?? 1, error: null })
      })
      .catch((error) => {
        if (cancelled) return
        setState({ key, rows: [], totalPages: 1, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [key, completed, page])

  function changeFilter(next) {
    setFilter(next)
    setPage(0)
    setNotice(null)
  }

  async function advance(row) {
    const step = NEXT_STEP[row.status]
    setBusy(true)
    setNotice(null)
    try {
      await changeOrderStatus(row.orderId, step.status)
      setNotice({ ok: true, text: `Order #${row.orderId} is now ${STATUS_LABELS[step.status].toLowerCase()}.` })
    } catch (error) {
      setNotice({ ok: false, text: `Order #${row.orderId} could not be updated: ${error.message}` })
    } finally {
      setBusy(false)
      // Reload either way: after a 409 another manager has probably changed the order already.
      setReloads((n) => n + 1)
    }
  }

  // The old rows stay on screen while new ones load, so the table does not jump after every click.
  const loading = state.key !== key
  const { rows, totalPages, error } = state

  return (
    <section className="admin-section" aria-labelledby="deliveries-heading">
      <div className="admin-toolbar">
        <h2 id="deliveries-heading">Deliveries</h2>
        <div className="filter-group" role="group" aria-label="Show deliveries">
          {FILTERS.map((f) => (
            <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => changeFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {notice?.ok && (
        <p className="form-success" role="status">
          {notice.text}
        </p>
      )}
      {notice && !notice.ok && (
        <p className="form-error" role="alert">
          {notice.text}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          Could not load deliveries: {error}
        </p>
      )}
      {loading && rows.length === 0 && !error && <p>Loading deliveries…</p>}
      {!loading && !error && rows.length === 0 && <p>No deliveries to show.</p>}

      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="admin-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Delivery ID</th>
                <th scope="col">Order</th>
                <th scope="col">Customer ID</th>
                <th scope="col">Product</th>
                <th scope="col" className="num">Quantity</th>
                <th scope="col" className="num">Total price</th>
                <th scope="col">Delivery address</th>
                <th scope="col">Status</th>
                <th scope="col">Completed</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const step = NEXT_STEP[row.status]
                return (
                  <tr key={row.deliveryId}>
                    <td>#{row.deliveryId}</td>
                    <td>
                      <span>#{row.orderId}</span>
                      <span className="cell-sub nowrap">{dateFormat.format(new Date(row.orderedAt))}</span>
                    </td>
                    <td>{row.customerId}</td>
                    <td>
                      <span>{row.productName}</span>
                      <span className="cell-sub">
                        {row.variantLabel} · Product ID {row.productId}
                      </span>
                    </td>
                    <td className="num">{row.quantity}</td>
                    <td className="num">{formatPrice(row.totalPrice)}</td>
                    <td>{row.deliveryAddress}</td>
                    <td>
                      <span className={`status status--${row.status.toLowerCase()}`}>{STATUS_LABELS[row.status]}</span>
                    </td>
                    <td>{row.completed ? 'Yes' : 'No'}</td>
                    <td>
                      {step && (
                        <button
                          type="button"
                          className="action-button"
                          aria-label={`${step.label}: order #${row.orderId}`}
                          disabled={busy || loading}
                          onClick={() => advance(row)}
                        >
                          {step.label}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="admin-pagination" aria-label="Delivery pages">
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
    </section>
  )
}
