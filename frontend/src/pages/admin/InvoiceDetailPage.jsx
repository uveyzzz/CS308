import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { downloadSalesInvoicePdf, fetchSalesInvoice } from '../../api/sales'
import { formatPrice } from '../../utils/money'
import '../checkout/checkout.css'

// Shown on the store's clock, like the invoice list and the PDF.
const ISSUED_AT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Istanbul',
})

/**
 * One invoice for the sales manager (SCRUM-68, requirement 11), opened from the invoice list.
 * A return invoice (SCRUM-76) has the same layout and says that the money went back.
 * The PDF is the same file the customer was emailed. Print uses the browser's print dialog,
 * which prints only the invoice (see the print rules in admin.css) and can also save it as a PDF.
 * area: 'sales' (default) or 'products' for the product manager (SCRUM-80), as in InvoiceListPage.
 */
export default function InvoiceDetailPage({ area = 'sales' }) {
  const { invoiceId } = useParams()
  // The list passes its dates and page, so "Back to invoices" returns to the same list.
  const { state: navState } = useLocation()
  const backTo = `/admin/${area}/invoices${navState?.listSearch ?? ''}`

  const [state, setState] = useState({ id: null, invoice: null, error: null })
  const [download, setDownload] = useState({ busy: false, error: null })

  useEffect(() => {
    let cancelled = false
    fetchSalesInvoice(invoiceId, area)
      .then((invoice) => {
        if (!cancelled) setState({ id: invoiceId, invoice, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ id: invoiceId, invoice: null, error })
      })
    return () => {
      cancelled = true
    }
  }, [invoiceId, area])

  async function downloadPdf(invoice) {
    setDownload({ busy: true, error: null })
    try {
      await downloadSalesInvoicePdf(invoice.invoiceId, invoice.invoiceNumber, area)
      setDownload({ busy: false, error: null })
    } catch (error) {
      setDownload({ busy: false, error: error.message })
    }
  }

  const back = (
    <Link to={backTo} className="invoice-back">
      ← Back to invoices
    </Link>
  )

  if (state.id !== invoiceId) {
    return (
      <div className="invoice-page">
        {back}
        <p role="status">Loading invoice…</p>
      </div>
    )
  }

  if (state.error) {
    return (
      <div className="invoice-page">
        {back}
        <p className="form-error" role="alert">
          {state.error.status === 404 ? 'This invoice does not exist.' : `Could not load the invoice: ${state.error.message}`}
        </p>
      </div>
    )
  }

  const { invoice } = state
  const isReturn = invoice.type === 'RETURN'
  return (
    <div className="invoice-page">
      {back}
      <article className="invoice invoice-printable" aria-label={`Invoice ${invoice.invoiceNumber}`}>
        <header className="invoice-head">
          <div>
            <h2>
              {isReturn ? 'Return invoice' : 'Invoice'} {invoice.invoiceNumber}
            </h2>
            <p className="invoice-meta">
              Issued {ISSUED_AT.format(new Date(invoice.issuedAt))} · Order #{invoice.orderId} ·{' '}
              {isReturn ? 'Refunded to card' : 'Paid with card'} ending {invoice.cardLast4}
            </p>
          </div>
          <div className="invoice-actions">
            <button
              type="button"
              className="primary-button"
              disabled={download.busy}
              onClick={() => downloadPdf(invoice)}
            >
              {download.busy ? 'Downloading…' : 'Download PDF'}
            </button>
            <button type="button" className="action-button" onClick={() => window.print()}>
              Print
            </button>
          </div>
        </header>
        {download.error && (
          <p className="form-error" role="alert">
            Could not download the invoice: {download.error}
          </p>
        )}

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
            {invoice.lines.map((line) => (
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
                {isReturn ? 'Total refund' : 'Total paid'}
              </th>
              <td aria-label={isReturn ? 'Total refund' : 'Total paid'}>{formatPrice(invoice.totalAmount)}</td>
            </tr>
          </tfoot>
        </table>
      </article>
    </div>
  )
}
