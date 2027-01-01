import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelOrder, downloadInvoicePdf, fetchMyOrders } from '../api/orders'
import ReturnItem from '../components/ReturnItem'
import { formatPrice } from '../utils/money'
import './orders.css'

const STATUS_LABELS = {
  PROCESSING: 'Processing',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function formatDate(value) {
  return DATE_FORMAT.format(new Date(value))
}

/** The order's invoice from SCRUM-36, downloaded as a PDF. */
function InvoiceLink({ orderId, invoiceNumber }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function download() {
    setBusy(true)
    setError(null)
    try {
      await downloadInvoicePdf(orderId, invoiceNumber)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="order-invoice">
      <button type="button" className="link-button" disabled={busy} onClick={download}>
        {busy ? 'Preparing invoice…' : `Invoice ${invoiceNumber} (PDF)`}
      </button>
      {error && (
        <span className="form-error" role="alert">
          Could not download the invoice: {error}
        </span>
      )}
    </span>
  )
}

/**
 * "Cancel order" with a confirm step (SCRUM-61). The first click only asks, because a cancelled
 * order cannot be brought back. "Keep order" gets the focus, so pressing Enter twice is harmless.
 */
function CancelOrder({ orderId, busy, onCancel }) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <button type="button" className="order-cancel-button" onClick={() => setAsking(true)}>
        Cancel order
      </button>
    )
  }
  return (
    <div className="order-cancel-confirm" role="group" aria-label={`Cancel order #${orderId}?`}>
      <span>Cancel this order? The money goes back to your card. This cannot be undone.</span>
      <button type="button" className="order-cancel-button" disabled={busy} onClick={onCancel}>
        {busy ? 'Cancelling…' : 'Yes, cancel it'}
      </button>
      <button type="button" className="link-button" autoFocus disabled={busy} onClick={() => setAsking(false)}>
        Keep order
      </button>
    </div>
  )
}

/**
 * The customer's past orders and where each one is (requirement 3, SCRUM-39). Newest first,
 * one card per order with its lines. The status comes from the backend, so a change made by a
 * product manager shows up the next time the page loads. An order that is still processing can be
 * cancelled here, with a refund (SCRUM-61, SCRUM-79), and products of a delivered order can be returned (SCRUM-66).
 */
export default function OrderHistoryPage() {
  const [page, setPage] = useState(0)
  // Raised after every cancel attempt and every new return, so the list is loaded again.
  const [reloads, setReloads] = useState(0)
  const [state, setState] = useState({ key: null, orders: [], totalPages: 1, error: null })
  const [cancellingId, setCancellingId] = useState(null)
  // The result of the last cancel, shown on that order's card: { orderId, kind, text }
  const [notice, setNotice] = useState(null)

  const key = `${page}:${reloads}`

  useEffect(() => {
    let cancelled = false
    fetchMyOrders({ page })
      .then((data) => {
        if (!cancelled) setState({ key, orders: data.content ?? [], totalPages: data.totalPages ?? 1, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ key, orders: [], totalPages: 1, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [key, page])

  async function cancel(orderId) {
    setCancellingId(orderId)
    setNotice(null)
    try {
      await cancelOrder(orderId)
      setNotice({ orderId, kind: 'success', text: 'Your order was cancelled and the money goes back to your card.' })
    } catch (error) {
      setNotice({ orderId, kind: 'error', text: `Could not cancel the order: ${error.message}` })
    } finally {
      setCancellingId(null)
      // Reload either way: after a 409 the order has probably been shipped in the meantime.
      setReloads((n) => n + 1)
    }
  }

  // The old cards stay on screen while the list loads again, so the page does not jump.
  const loading = state.key !== key
  const { orders, totalPages, error } = state

  return (
    <section className="orders-page">
      <h1>My orders</h1>

      {error && (
        <p className="form-error" role="alert">
          Could not load your orders: {error}
        </p>
      )}
      {loading && orders.length === 0 && !error && <p>Loading your orders…</p>}

      {!loading && !error && orders.length === 0 && (
        <div className="orders-empty">
          <p>You have not placed any orders yet.</p>
          <Link to="/products" className="primary-button">
            Start shopping
          </Link>
        </div>
      )}

      {orders.length > 0 && (
        <ol className="order-list" aria-busy={loading}>
          {orders.map((order) => (
            <li key={order.id}>
              <article className="order-card" aria-labelledby={`order-${order.id}-title`}>
                <header className="order-card-head">
                  <div>
                    <h2 id={`order-${order.id}-title`}>Order #{order.id}</h2>
                    <p className="order-meta">Placed on {formatDate(order.createdAt)}</p>
                  </div>
                  <div className="order-state">
                    <span className={`order-status order-status--${order.status.toLowerCase()}`}>
                      {STATUS_LABELS[order.status] ?? order.status}
                    </span>
                    {order.status === 'DELIVERED' && order.deliveredAt && (
                      <span className="order-meta">Delivered on {formatDate(order.deliveredAt)}</span>
                    )}
                  </div>
                </header>

                <ul className="order-lines">
                  {order.items.map((item) => (
                    <li key={item.variantId} className="order-line">
                      <div>
                        <span className="order-line-name">{item.productName}</span>
                        <span className="order-meta">
                          {item.variantLabel} · {item.quantity} × {formatPrice(item.unitPrice)}
                        </span>
                      </div>
                      <span className="order-line-total">{formatPrice(item.lineTotal)}</span>
                      <ReturnItem orderId={order.id} item={item} onRequested={() => setReloads((n) => n + 1)} />
                    </li>
                  ))}
                </ul>

                <footer className="order-card-foot">
                  <div className="order-foot-info">
                    <span className="order-meta">Ships to {order.shippingAddress}</span>
                    {order.invoiceNumber && <InvoiceLink orderId={order.id} invoiceNumber={order.invoiceNumber} />}
                  </div>
                  <span className="order-total">
                    Total <strong>{formatPrice(order.totalAmount)}</strong>
                  </span>
                </footer>

                {order.status === 'PROCESSING' && (
                  <CancelOrder
                    orderId={order.id}
                    busy={cancellingId === order.id}
                    onCancel={() => cancel(order.id)}
                  />
                )}
                {notice?.orderId === order.id && (
                  <p
                    role={notice.kind === 'error' ? 'alert' : 'status'}
                    className={notice.kind === 'error' ? 'form-error' : 'order-notice'}
                  >
                    {notice.text}
                  </p>
                )}
              </article>
            </li>
          ))}
        </ol>
      )}

      {totalPages > 1 && (
        <nav className="order-pagination" aria-label="Order pages">
          <button type="button" disabled={loading || page <= 0} onClick={() => setPage(page - 1)}>
            Newer
          </button>
          <span>
            Page {page + 1} of {totalPages}
          </span>
          <button type="button" disabled={loading || page >= totalPages - 1} onClick={() => setPage(page + 1)}>
            Older
          </button>
        </nav>
      )}
    </section>
  )
}
