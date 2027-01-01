import { useState } from 'react'
import { downloadReturnInvoicePdf, requestReturn } from '../api/orders'
import { formatPrice } from '../utils/money'

const RETURN_LABELS = {
  REQUESTED: 'Return requested, waiting for the store',
  APPROVED: 'Return approved, please send the product back',
  REJECTED: 'Return not approved',
  REFUNDED: 'Refunded',
}

/**
 * The return part of one order line (SCRUM-66, requirement 16): the returns so far, refunded ones
 * with their invoice (SCRUM-76), and a button
 * that opens a small form while something can still be returned. The backend decides what can be
 * returned (returnableQuantity), so the 30-day rule is not repeated here.
 */
export default function ReturnItem({ orderId, item, onRequested }) {
  const [open, setOpen] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [downloadError, setDownloadError] = useState(null)

  const returns = item.returns ?? []
  const left = item.returnableQuantity ?? 0
  if (returns.length === 0 && left === 0) return null

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await requestReturn(orderId, { orderItemId: item.orderItemId, quantity, reason })
      setOpen(false)
      setQuantity(1)
      setReason('')
      onRequested()
    } catch (err) {
      setError(err.fieldErrors?.quantity ?? err.fieldErrors?.reason ?? err.message)
    } finally {
      setBusy(false)
    }
  }

  async function downloadInvoice(r) {
    setDownloadError(null)
    try {
      await downloadReturnInvoicePdf(orderId, r.id, r.invoiceNumber)
    } catch (err) {
      setDownloadError(err.message)
    }
  }

  return (
    <div className="order-return">
      {returns.map((r) => (
        <p key={r.id} className={`order-return-state order-return-state--${r.status.toLowerCase()}`}>
          {r.quantity} × {RETURN_LABELS[r.status] ?? r.status}
          {r.status !== 'REJECTED' && ` (${formatPrice(r.refundAmount)})`}
          {r.invoiceNumber && (
            <button type="button" className="link-button" onClick={() => downloadInvoice(r)}>
              Return invoice {r.invoiceNumber} (PDF)
            </button>
          )}
        </p>
      ))}
      {downloadError && (
        <p className="form-error" role="alert">
          Could not download the return invoice: {downloadError}
        </p>
      )}

      {left > 0 && !open && (
        <button type="button" className="link-button" aria-label={`Return ${item.productName}`} onClick={() => setOpen(true)}>
          Return this product
        </button>
      )}

      {left > 0 && open && (
        <form className="order-return-form" onSubmit={submit} aria-label={`Return ${item.productName}`}>
          <label>
            Quantity
            <select value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
              {Array.from({ length: left }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reason (optional)
            <input type="text" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <p className="order-meta">
            You will get {formatPrice(item.unitPrice * quantity)} back, the price you paid, after the store receives
            the product.
          </p>
          <div className="order-return-actions">
            <button type="submit" className="order-cancel-button" disabled={busy}>
              {busy ? 'Sending…' : 'Request return'}
            </button>
            <button type="button" className="link-button" disabled={busy} onClick={() => setOpen(false)}>
              Keep it
            </button>
          </div>
          {error && (
            <p className="form-error" role="alert">
              Could not request the return: {error}
            </p>
          )}
        </form>
      )}
    </div>
  )
}
