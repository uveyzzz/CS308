import { useEffect, useState } from 'react'
import { changeOrderStatus, fetchDeliveries } from '../../api/deliveries'
import { formatPrice } from '../../utils/money'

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

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** Puts consecutive rows of the same order together. The list comes sorted by order. */
function groupByOrder(rows) {
  const orders = []
  for (const row of rows) {
    const last = orders.at(-1)
    if (last && last.orderId === row.orderId) {
      last.lines.push(row)
      last.totalPrice += Number(row.totalPrice)
      last.quantity += row.quantity
    } else {
      orders.push({
        orderId: row.orderId,
        customerId: row.customerId,
        deliveryAddress: row.deliveryAddress,
        status: row.status,
        completed: row.completed,
        orderedAt: row.orderedAt,
        quantity: row.quantity,
        totalPrice: Number(row.totalPrice),
        lines: [row],
      })
    }
  }
  return orders
}

/**
 * The Deliveries tab of product management (SCRUM-40, requirement 12): the delivery list,
 * oldest order first, with a button that moves each order to its next status.
 *
 * The backend sends one row per order line. They are shown grouped by order (TA feedback on the
 * progress demo): an order with two products is one row with both products and one button,
 * because the status belongs to the whole order.
 */
export default function DeliveryListPage() {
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
      setNotice({ kind: 'success', text: `Order #${row.orderId} is now ${STATUS_LABELS[step.status].toLowerCase()}.` })
    } catch (error) {
      setNotice({ kind: 'error', text: `Order #${row.orderId} could not be updated: ${error.message}` })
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
    <div className="deliveries">
      <div className="admin-toolbar">
        <p className="admin-intro">Oldest orders first. Each row is one order with all its products.</p>
        <div className="filter-group" role="group" aria-label="Show deliveries">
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
          Could not load deliveries: {error}
        </p>
      )}
      {loading && rows.length === 0 && !error && <p>Loading deliveries…</p>}
      {!loading && !error && rows.length === 0 && <p className="empty-state">No deliveries to show.</p>}

      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="admin-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Customer ID</th>
                <th scope="col">Products</th>
                <th scope="col" className="num">Quantity</th>
                <th scope="col" className="num">Total price</th>
                <th scope="col">Delivery address</th>
                <th scope="col">Status</th>
                <th scope="col">Completed</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {groupByOrder(rows).map((order) => {
                const step = NEXT_STEP[order.status]
                return (
                  <tr key={order.orderId} aria-label={`Order #${order.orderId}`}>
                    <td>
                      <span>#{order.orderId}</span>
                      <span className="cell-sub nowrap">{DATE_FORMAT.format(new Date(order.orderedAt))}</span>
                    </td>
                    <td>{order.customerId}</td>
                    <td>
                      <ul className="delivery-lines">
                        {order.lines.map((line) => (
                          <li key={line.deliveryId}>
                            <span>
                              {line.productName} × {line.quantity}
                            </span>
                            <span className="cell-sub">
                              {line.variantLabel} · Product ID {line.productId} · Delivery #{line.deliveryId} ·{' '}
                              {formatPrice(line.totalPrice)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="num">{order.quantity}</td>
                    <td className="num">{formatPrice(order.totalPrice)}</td>
                    <td>{order.deliveryAddress}</td>
                    <td>
                      <span className={`status status--${order.status.toLowerCase()}`}>{STATUS_LABELS[order.status]}</span>
                    </td>
                    <td>{order.completed ? 'Yes' : 'No'}</td>
                    <td>
                      {step && (
                        <button
                          type="button"
                          className="action-button"
                          aria-label={`${step.label}: order #${order.orderId}`}
                          disabled={busy || loading}
                          onClick={() => advance(order)}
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
    </div>
  )
}
