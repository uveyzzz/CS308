import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fetchSalesReport } from '../../api/sales'
import FormField from '../../components/FormField'
import SalesChart from '../../components/SalesChart'
import { checkDayRange, daysBefore, isDay, toDay } from '../../utils/dates'
import { formatPrice } from '../../utils/money'

// Without dates in the address, the report opens on the last 30 days, today included.
const DEFAULT_DAYS = 30

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const formatDay = (day) => DAY.format(new Date(`${day}T00:00:00Z`))

/**
 * The Revenue tab of sales management (SCRUM-67, requirement 11): revenue, refunds, cost and
 * profit or loss between two days, in total and per day. The range is kept in the address
 * (?from=&to=), like the invoice list.
 */
export default function ReportPage() {
  const [params, setParams] = useSearchParams()
  const [today] = useState(() => new Date())
  const from = isDay(params.get('from')) ? params.get('from') : daysBefore(today, DEFAULT_DAYS - 1)
  const to = isDay(params.get('to')) ? params.get('to') : toDay(today)
  const key = `${from}:${to}`

  const [formErrors, setFormErrors] = useState({})
  const [state, setState] = useState({ key: null, report: null, error: null })

  useEffect(() => {
    let cancelled = false
    fetchSalesReport({ from, to })
      .then((report) => {
        if (!cancelled) setState({ key, report, error: null })
      })
      .catch((error) => {
        if (cancelled) return
        setFormErrors(error.fieldErrors ?? {})
        setState({ key, report: null, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [key, from, to])

  function show(event) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const nextFrom = String(data.get('from') ?? '')
    const nextTo = String(data.get('to') ?? '')
    const errors = checkDayRange(nextFrom, nextTo)
    setFormErrors(errors)
    if (Object.keys(errors).length > 0) return
    setParams({ from: nextFrom, to: nextTo })
  }

  const loading = state.key !== key
  const { report, error } = state
  const totals = report?.totals
  const loss = totals && Number(totals.profit) < 0
  const hasSales = report?.days.some((d) => Number(d.revenue) !== 0 || Number(d.refunds) !== 0)

  return (
    <div className="report">
      <form key={key} className="date-range" onSubmit={show} noValidate aria-label="Report dates">
        <FormField label="From" type="date" name="from" defaultValue={from} max={toDay(today)} error={formErrors.from} />
        <FormField label="To" type="date" name="to" defaultValue={to} max={toDay(today)} error={formErrors.to} />
        <button type="submit" className="action-button">
          Show report
        </button>
      </form>

      <p className="admin-intro" role="status">
        {loading
          ? 'Loading the report…'
          : report
            ? `${formatDay(report.from)} – ${formatDay(report.to)}: ${totals.orders} order${totals.orders === 1 ? '' : 's'}.`
            : ''}
      </p>

      {error && !loading && (
        <p className="form-error" role="alert">
          Could not load the report: {error}
        </p>
      )}

      {report && (
        <div aria-busy={loading}>
          <dl className="report-totals">
            <div>
              <dt>Revenue</dt>
              <dd>{formatPrice(totals.revenue)}</dd>
            </div>
            <div>
              <dt>Refunds</dt>
              <dd>{formatPrice(totals.refunds)}</dd>
            </div>
            <div>
              <dt>Cost</dt>
              <dd>{formatPrice(totals.cost)}</dd>
            </div>
            <div className={loss ? 'report-total-loss' : 'report-total-profit'}>
              <dt>{loss ? 'Loss' : 'Profit'}</dt>
              <dd>{formatPrice(totals.profit)}</dd>
            </div>
          </dl>
          <p className="report-note">
            Profit = revenue − refunds − cost. Costs are the ones saved with each order; returned items are back
            in stock, so their cost is taken off on the day of the refund. Cancelled orders are not counted.
          </p>

          {hasSales ? (
            <>
              <SalesChart days={report.days} />
              <details className="report-table">
                <summary>Show the numbers per day</summary>
                <div className="table-scroll">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th scope="col">Day</th>
                        <th scope="col" className="num">
                          Orders
                        </th>
                        <th scope="col" className="num">
                          Revenue
                        </th>
                        <th scope="col" className="num">
                          Refunds
                        </th>
                        <th scope="col" className="num">
                          Cost
                        </th>
                        <th scope="col" className="num">
                          Profit
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.days.map((d) => (
                        <tr key={d.date}>
                          <td className="nowrap">{formatDay(d.date)}</td>
                          <td className="num">{d.orders}</td>
                          <td className="num">{formatPrice(d.revenue)}</td>
                          <td className="num">{formatPrice(d.refunds)}</td>
                          <td className="num">{formatPrice(d.cost)}</td>
                          <td className="num">{formatPrice(d.profit)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          ) : (
            <p className="empty-state">No sales or refunds in these dates.</p>
          )}
        </div>
      )}
    </div>
  )
}
