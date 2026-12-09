import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { downloadInvoicePdf, fetchInvoice } from '../../api/orders'
import { formatPrice } from '../../utils/money'

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * The backend sends times like "2026-12-09T12:00:00.123456789Z". Some browsers cannot read more
 * than three digits after the second, and Intl throws on an unreadable date, which would turn
 * the confirmation of a paid order into a blank page (SCRUM-49). So cut the fraction to
 * milliseconds and fall back to an empty string instead of throwing.
 */
function formatIssueDate(value) {
  if (!value) return ''
  const date = new Date(String(value).replace(/(\.\d{3})\d+/, '$1'))
  return Number.isNaN(date.getTime()) ? '' : DATE_FORMAT.format(date)
}

/**
 * Shown after a successful payment (SCRUM-37): the invoice from SCRUM-36 and a button to
 * download it as a PDF. The order's own answer is shown at once; the full invoice (customer,
 * addresses, issue date) replaces it as soon as it arrives. If the invoice cannot be loaded,
 * the order is still placed, so the confirmation stays and only says so.
 */
export default function OrderConfirmation({ order }) {
  const [invoice, setInvoice] = useState(null)
  const [invoiceError, setInvoiceError] = useState(null)
  const [download, setDownload] = useState({ busy: false, error: null })
  const headingRef = useRef(null)

  // The form disappears, so move the keyboard and screen reader focus to the result.
  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchInvoice(order.id)
      .then((data) => {
        if (!cancelled) setInvoice(data)
      })
      .catch((error) => {
        if (!cancelled) setInvoiceError(error.message)
      })
    return () => {
      cancelled = true
    }
  }, [order.id])

  async function downloadPdf() {
    setDownload({ busy: true, error: null })
    try {
      await downloadInvoicePdf(order.id, order.invoiceNumber)
      setDownload({ busy: false, error: null })
    } catch (error) {
      setDownload({ busy: false, error: error.message })
    }
  }

  const lines = invoice?.lines ?? order.items
  const total = invoice?.totalAmount ?? order.totalAmount

  return (
    <section className="checkout-done" aria-labelledby="checkout-done-title">
      <h1 id="checkout-done-title" ref={headingRef} tabIndex={-1}>
        Thank you, your order is placed
      </h1>
      <p className="checkout-lead">
        Order #{order.id} is being processed. A copy of the invoice is being emailed to you.
      </p>

      <article className="invoice" aria-label={`Invoice ${order.invoiceNumber}`}>
        <header className="invoice-head">
          <div>
            <h2>Invoice {order.invoiceNumber}</h2>
            <p className="invoice-meta">
              Issued {formatIssueDate(invoice?.issuedAt ?? order.createdAt)} · Paid with card ending{' '}
              {order.cardLast4}
            </p>
          </div>
          <button type="button" className="primary-button" disabled={download.busy} onClick={downloadPdf}>
            {download.busy ? 'Downloading…' : 'Download PDF'}
          </button>
        </header>
        {download.error && (
          <p className="form-error" role="alert">
            Could not download the invoice: {download.error}
          </p>
        )}

        {invoice && (
          <dl className="invoice-parties">
            <div>
              <dt>Billed to</dt>
              <dd>
                {invoice.customerName}
                <br />
                {invoice.customerEmail}
                <br />
                {invoice.customerTaxId && (
                  <>
                    Tax ID: {invoice.customerTaxId}
                    <br />
                  </>
                )}
                {invoice.billingAddress}
              </dd>
            </div>
            <div>
              <dt>Ships to</dt>
              <dd>{invoice.shippingAddress}</dd>
            </div>
          </dl>
        )}
        {invoiceError && (
          <p className="invoice-meta" role="status">
            The invoice details could not be loaded ({invoiceError}). You can still download the PDF or find it
            under My orders.
          </p>
        )}

        <table className="invoice-lines">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">Qty</th>
              <th scope="col">Unit price</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={`${line.productName}-${line.variantLabel}`}>
                <td>
                  {line.productName}
                  <span className="invoice-meta"> {line.variantLabel}</span>
                </td>
                <td>{line.quantity}</td>
                <td>{formatPrice(line.unitPrice)}</td>
                <td>{formatPrice(line.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Total paid
              </th>
              <td aria-label="Total paid">{formatPrice(total)}</td>
            </tr>
          </tfoot>
        </table>
      </article>

      <p className="checkout-next">
        <Link to="/account/orders">View my orders</Link>
        <Link to="/products">Continue shopping</Link>
      </p>
    </section>
  )
}
