import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchSalesInvoices } from '../../api/sales'
import FormField from '../../components/FormField'
import { checkDayRange, daysBefore, isDay, toDay } from '../../utils/dates'
import { formatPrice } from '../../utils/money'

// Without dates in the address, the list opens on the last 30 days, today included.
const DEFAULT_DAYS = 30

const STATUS_LABELS = {
  PROCESSING: 'Processing',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

// The backend picks invoices by the store's day (Istanbul), so the dates are shown on that clock too.
const STORE_TIME_ZONE = 'Europe/Istanbul'
const ISSUED_AT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: STORE_TIME_ZONE,
})
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** '2026-12-01' -> '1 Dec 2026'. */
function formatDay(day) {
  return DAY.format(new Date(`${day}T00:00:00Z`))
}

/**
 * The Invoices tab of sales management (SCRUM-63, requirement 11): every invoice issued between
 * two days, newest first. The range and the page are kept in the address (?from=&to=&page=), so
 * the browser's back button and a copied link bring the same list back.
 *
 * area: 'sales' (default) or 'products'. The product manager's Invoices tab (SCRUM-80) is this
 * same page with area 'products'; it picks both the page addresses and the backend path.
 */
export default function InvoiceListPage({ area = 'sales' }) {
  const [params, setParams] = useSearchParams()
  // Read once, so the default range stays the same while the page is open.
  const [today] = useState(() => new Date())
  const from = isDay(params.get('from')) ? params.get('from') : daysBefore(today, DEFAULT_DAYS - 1)
  const to = isDay(params.get('to')) ? params.get('to') : toDay(today)
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [formErrors, setFormErrors] = useState({})
  const [state, setState] = useState({ key: null, rows: [], total: 0, totalPages: 1, error: null })
  const key = `${from}:${to}:${page}`

  useEffect(() => {
    let cancelled = false
    fetchSalesInvoices({ from, to, page: page - 1, area })
      .then((data) => {
        if (cancelled) return
        setState({
          key,
          rows: data.content ?? [],
          total: data.totalElements ?? 0,
          totalPages: data.totalPages ?? 1,
          error: null,
        })
      })
      .catch((error) => {
        if (cancelled) return
        // A date the backend refused (for example a hand-edited address) is shown under its field.
        setFormErrors(error.fieldErrors ?? {})
        setState({ key, rows: [], total: 0, totalPages: 1, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [key, from, to, page, area])

  function search(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const nextFrom = String(data.get('from') ?? '')
    const nextTo = String(data.get('to') ?? '')
    const errors = checkDayRange(nextFrom, nextTo)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    // A new range starts again from the first page.
    setParams({ from: nextFrom, to: nextTo })
  }

  /** The address of a page of this range: ?from=…&to=…, plus &page=… after the first page. */
  function listParams(pageNumber) {
    return { from, to, ...(pageNumber > 1 ? { page: String(pageNumber) } : {}) }
  }

  function goTo(next) {
    setParams(listParams(next))
  }

  // The old rows stay on screen while the next page loads, so the table does not jump.
  const loading = state.key !== key
  const { rows, total, totalPages, error } = state

  return (
    <div className="invoices">
      {/* key: going back to another range in the browser's history puts its dates in the fields. */}
      <form key={`${from}:${to}`} className="date-range" onSubmit={search} noValidate aria-label="Invoice dates">
        <FormField label="From" type="date" name="from" defaultValue={from} max={toDay(today)} error={formErrors.from} />
        <FormField label="To" type="date" name="to" defaultValue={to} max={toDay(today)} error={formErrors.to} />
        <button type="submit" className="action-button">
          Show invoices
        </button>
      </form>

      <p className="admin-intro" role="status">
        {loading
          ? 'Loading invoices…'
          : error
            ? null
            : `${total === 1 ? '1 invoice' : `${total} invoices`} from ${formatDay(from)} to ${formatDay(to)}, newest first.`}
      </p>

      {error && (
        <p className="form-error" role="alert">
          Could not load invoices: {error}
        </p>
      )}
      {!loading && !error && rows.length === 0 && <p className="empty-state">No invoices in these dates.</p>}

      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="admin-table" aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Date</th>
                <th scope="col">Customer</th>
                <th scope="col">Order</th>
                <th scope="col">Order status</th>
                <th scope="col" className="num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.invoiceId} aria-label={`Invoice ${row.invoiceNumber}`}>
                  <td className="nowrap">
                    {/* The list's dates and page go along, so the invoice page can link back to them. */}
                    <Link
                      to={`/admin/${area}/invoices/${row.invoiceId}`}
                      state={{ listSearch: `?${new URLSearchParams(listParams(page))}` }}
                      aria-label={`Open invoice ${row.invoiceNumber}`}
                    >
                      {row.invoiceNumber}
                    </Link>
                  </td>
                  <td className="nowrap">{ISSUED_AT.format(new Date(row.issuedAt))}</td>
                  <td>
                    <span>{row.customerName}</span>
                    <span className="cell-sub">{row.customerEmail}</span>
                  </td>
                  <td>#{row.orderId}</td>
                  <td>
                    <span className={`status status--${row.orderStatus.toLowerCase()}`}>
                      {STATUS_LABELS[row.orderStatus] ?? row.orderStatus}
                    </span>
                  </td>
                  <td className="num">{formatPrice(row.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="admin-pagination" aria-label="Invoice pages">
          <button type="button" disabled={loading || page <= 1} onClick={() => goTo(page - 1)}>
            Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button type="button" disabled={loading || page >= totalPages} onClick={() => goTo(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </div>
  )
}
