import { useEffect, useMemo, useState } from 'react'
import { applyDiscount, changeProductPrice, fetchPricingProducts } from '../../api/sales'
import { formatPrice } from '../../utils/money'

/** "12.50" -> 12.5; anything that is not a price with at most 2 decimals -> null. */
function parseAmount(text) {
  const value = String(text).trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null
  return Number(value)
}

const formatRate = (rate) => `${Number(rate).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`

/**
 * Prices and discounts tab of sales management (SCRUM-62, requirement 11). The sales manager
 * changes a product's price in its row, or ticks products and gives them all the same discount.
 * The discounted price is worked out by the database and shown in "Customers pay".
 */
export default function PricingPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(() => new Set())
  const [drafts, setDrafts] = useState({})
  const [rate, setRate] = useState('')
  const [rateError, setRateError] = useState('')
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchPricingProducts()
      .then(setRows)
      .catch((err) => setLoadError(`Could not load the products: ${err.message}`))
      .finally(() => setLoading(false))
  }, [])

  const shown = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('tr')
    if (!term) return rows
    return rows.filter((row) => `${row.name} ${row.categoryName}`.toLocaleLowerCase('tr').includes(term))
  }, [rows, search])

  const allShownSelected = shown.length > 0 && shown.every((row) => selected.has(row.id))

  function replaceRows(updated) {
    const byId = new Map(updated.map((row) => [row.id, row]))
    setRows((current) => current.map((row) => byId.get(row.id) ?? row))
  }

  function toggle(id) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleAllShown() {
    setSelected((current) => {
      const next = new Set(current)
      for (const row of shown) {
        if (allShownSelected) next.delete(row.id)
        else next.add(row.id)
      }
      return next
    })
  }

  async function savePrice(row) {
    const price = parseAmount(drafts[row.id])
    if (price === null || price <= 0) {
      setNotice({ tone: 'error', text: `Enter a price above 0 with at most 2 decimals for ${row.name}.` })
      return
    }
    setBusy(true)
    setNotice(null)
    try {
      const updated = await changeProductPrice(row.id, price)
      replaceRows([updated])
      setDrafts(({ [row.id]: _saved, ...rest }) => rest)
      setNotice({ tone: 'success', text: `${row.name} now costs ${formatPrice(updated.price)}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: err.fieldErrors?.price ?? err.message })
    } finally {
      setBusy(false)
    }
  }

  async function discount(newRate) {
    const ids = rows.filter((row) => selected.has(row.id)).map((row) => row.id)
    setBusy(true)
    setNotice(null)
    try {
      const updated = await applyDiscount(ids, newRate)
      replaceRows(updated)
      setSelected(new Set())
      setRate('')
      const count = `${updated.length} product${updated.length === 1 ? '' : 's'}`
      setNotice({
        tone: 'success',
        text: newRate === 0 ? `Discount removed from ${count}.` : `${formatRate(newRate)} discount applied to ${count}.`,
      })
    } catch (err) {
      setNotice({ tone: 'error', text: err.fieldErrors?.discountRate ?? err.fieldErrors?.productIds ?? err.message })
    } finally {
      setBusy(false)
    }
  }

  function submitDiscount(event) {
    event.preventDefault()
    const value = parseAmount(rate)
    if (value === null || value <= 0 || value >= 100) {
      setRateError('Enter a rate above 0 and below 100, with at most 2 decimals.')
      return
    }
    setRateError('')
    discount(value)
  }

  if (loading) return <p className="admin-intro">Loading products…</p>
  if (loadError)
    return (
      <p className="form-error" role="alert">
        {loadError}
      </p>
    )

  return (
    <div className="pricing">
      <p className="admin-intro">
        Change a price in its row, or tick products and give them a discount. Customers who saved a discounted
        product in their wishlist are told about the new price.
      </p>

      <div className="admin-toolbar">
        <label className="pricing-search">
          <span className="visually-hidden">Search products</span>
          <input
            type="search"
            placeholder="Search by name or category"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <form className="pricing-discount" onSubmit={submitDiscount} noValidate aria-label="Discount">
          <label>
            Discount (%)
            <input
              inputMode="decimal"
              value={rate}
              onChange={(event) => setRate(event.target.value)}
              aria-invalid={rateError ? 'true' : undefined}
              aria-describedby={rateError ? 'discount-rate-error' : undefined}
            />
          </label>
          <button type="submit" className="action-button" disabled={busy || selected.size === 0}>
            Apply to {selected.size} selected
          </button>
          <button
            type="button"
            className="action-button"
            disabled={busy || selected.size === 0}
            onClick={() => {
              setRateError('')
              discount(0)
            }}
          >
            Remove discount
          </button>
        </form>
      </div>
      {rateError && (
        <p id="discount-rate-error" className="form-error" role="alert">
          {rateError}
        </p>
      )}

      {notice && (
        <p className={`notice notice-${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      )}

      {shown.length === 0 ? (
        <p className="empty-state">{rows.length === 0 ? 'There are no products yet.' : 'No product matches the search.'}</p>
      ) : (
        <div className="table-scroll">
          <table className="admin-table pricing-table" aria-busy={busy}>
            <thead>
              <tr>
                <th scope="col">
                  <input
                    type="checkbox"
                    checked={allShownSelected}
                    onChange={toggleAllShown}
                    aria-label="Select all shown products"
                  />
                </th>
                <th scope="col">Product</th>
                <th scope="col">Price</th>
                <th scope="col" className="num">
                  Discount
                </th>
                <th scope="col" className="num">
                  Customers pay
                </th>
                <th scope="col" className="num">
                  Stock
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const draft = drafts[row.id] ?? Number(row.price).toFixed(2)
                const changed = drafts[row.id] !== undefined && parseAmount(draft) !== Number(row.price)
                const discounted = Number(row.discountRate) > 0
                return (
                  <tr key={row.id} className={selected.has(row.id) ? 'is-selected' : undefined}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={() => toggle(row.id)}
                        aria-label={`Select ${row.name}`}
                      />
                    </td>
                    <td>
                      <div className="pricing-product">
                        {row.imageUrl && <img src={row.imageUrl} alt="" />}
                        <span>
                          {row.name}
                          <span className="cell-sub">{row.categoryName}</span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <form
                        className="pricing-price"
                        noValidate
                        onSubmit={(event) => {
                          event.preventDefault()
                          savePrice(row)
                        }}
                      >
                        <input
                          inputMode="decimal"
                          value={draft}
                          onChange={(event) => setDrafts((current) => ({ ...current, [row.id]: event.target.value }))}
                          aria-label={`Price of ${row.name}`}
                        />
                        <button
                          type="submit"
                          className="action-button"
                          disabled={busy || !changed}
                          aria-label={`Save price of ${row.name}`}
                        >
                          Save
                        </button>
                      </form>
                    </td>
                    <td className="num">{discounted ? formatRate(row.discountRate) : '—'}</td>
                    <td className="num">
                      {discounted && <s className="cell-sub">{formatPrice(row.price)}</s>}
                      <strong>{formatPrice(row.finalPrice)}</strong>
                    </td>
                    <td className="num">{row.totalStock}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
