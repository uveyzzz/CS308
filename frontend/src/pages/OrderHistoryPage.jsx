import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { downloadInvoicePdf, fetchMyOrders } from '../api/orders'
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
 * The customer's past orders and where each one is (requirement 3, SCRUM-39). Newest first,
 * one card per order with its lines. The status comes from the backend, so a change made by a
 * product manager shows up the next time the page loads.
 */
export default function OrderHistoryPage() {
  const [page, setPage] = useState(0)
  const [state, setState] = useState({ page: null, orders: [], totalPages: 1, error: null })

  useEffect(() => {
    let cancelled = false
    fetchMyOrders({ page })
      .then((data) => {
        if (!cancelled) setState({ page, orders: data.content ?? [], totalPages: data.totalPages ?? 1, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ page, orders: [], totalPages: 1, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [page])

  const loading = state.page !== page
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
