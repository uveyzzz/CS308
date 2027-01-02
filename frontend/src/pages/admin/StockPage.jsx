import { useEffect, useMemo, useState } from 'react'
import { fetchStock, setVariantStock } from '../../api/catalogAdmin'
import './catalog-admin.css'

/** A variant with this many or fewer left is highlighted as low on stock. */
export const LOW_STOCK = 5

/** "12" -> 12; anything that is not a whole number from 0 to 100000 -> null. */
function parseStock(text) {
  const value = String(text).trim()
  if (!/^\d+$/.test(value)) return null
  const stock = Number(value)
  return stock <= 100000 ? stock : null
}

const label = (row) => `${row.productName} ${row.size} / ${row.color}`

/**
 * Stock tab of product management (SCRUM-70, requirement 12): every size and colour with its stock,
 * low and empty ones highlighted, and a field to set a new value. The page sends the value it showed
 * with the change, so an order placed meanwhile is never overwritten: the backend answers 409 and the
 * list is reloaded with the real number.
 */
export default function StockPage() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloads, setReloads] = useState(0)
  const [drafts, setDrafts] = useState({})
  const [notice, setNotice] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [search, setSearch] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchStock()
      .then((list) => {
        if (!cancelled) {
          setRows(list)
          setLoadError('')
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(`Could not load the stock: ${err.message}`)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  const shown = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('tr')
    return rows.filter(
      (row) =>
        (!onlyLow || row.stock <= LOW_STOCK) &&
        (!term || `${row.productName} ${row.sku}`.toLocaleLowerCase('tr').includes(term)),
    )
  }, [rows, search, onlyLow])

  const active = rows.filter((row) => row.productActive)
  const outCount = active.filter((row) => row.stock === 0).length
  const lowCount = active.filter((row) => row.stock > 0 && row.stock <= LOW_STOCK).length

  async function save(row) {
    const stock = parseStock(drafts[row.variantId])
    if (stock === null) {
      setNotice({ tone: 'error', text: `Enter a whole number from 0 to 100000 for ${label(row)}.` })
      return
    }
    setBusyId(row.variantId)
    setNotice(null)
    try {
      const updated = await setVariantStock(row.variantId, stock, row.stock)
      setRows((current) => current.map((r) => (r.variantId === row.variantId ? { ...r, stock: updated.stock } : r)))
      setDrafts(({ [row.variantId]: _saved, ...rest }) => rest)
      setNotice({ tone: 'success', text: `${label(row)}: stock is now ${updated.stock}.` })
    } catch (err) {
      setNotice({ tone: 'error', text: `${label(row)}: ${err.fieldErrors?.stock ?? err.message}` })
      // The stock changed meanwhile: show the real number, and keep what the manager typed.
      if (err.status === 409) setReloads((n) => n + 1)
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <p role="status">Loading stock…</p>
  if (loadError)
    return (
      <p className="form-error" role="alert">
        {loadError}
      </p>
    )

  return (
    <div className="catalog-admin">
      <p className="admin-intro">
        Set how many of each size and colour are on the shelf. Rows with {LOW_STOCK} or fewer left are highlighted.
      </p>
      <p className="stock-summary">
        {outCount} out of stock, {lowCount} low on stock.
      </p>

      <div className="admin-toolbar">
        <label className="stock-search">
          <span className="visually-hidden">Search products</span>
          <input
            type="search"
            placeholder="Search by product or SKU"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="stock-only-low">
          <input type="checkbox" checked={onlyLow} onChange={(event) => setOnlyLow(event.target.checked)} />
          Only low stock
        </label>
      </div>

      <div aria-live="polite">
        {notice && (
          <p role={notice.tone === 'error' ? 'alert' : 'status'} className={`notice notice-${notice.tone}`}>
            {notice.text}
          </p>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="empty-state">{rows.length === 0 ? 'There are no products yet.' : 'No size or colour matches.'}</p>
      ) : (
        <div className="table-scroll">
          <table className="admin-table stock-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Size / Colour</th>
                <th scope="col">SKU</th>
                <th scope="col" className="num">
                  Stock
                </th>
                <th scope="col">New stock</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => {
                const draft = drafts[row.variantId] ?? String(row.stock)
                const changed = drafts[row.variantId] !== undefined && draft.trim() !== String(row.stock)
                const level = row.stock === 0 ? 'out' : row.stock <= LOW_STOCK ? 'low' : null
                return (
                  <tr
                    key={row.variantId}
                    aria-label={label(row)}
                    className={[level && `stock-${level}`, !row.productActive && 'row-removed'].filter(Boolean).join(' ') || undefined}
                  >
                    <td>
                      {row.productName}
                      {!row.productActive && <span className="cell-sub">Removed from the shop</span>}
                    </td>
                    <td>
                      {row.size} / {row.color}
                    </td>
                    <td className="nowrap">{row.sku}</td>
                    <td className="num">
                      {row.stock}
                      {level && (
                        <span className={`status stock-level stock-level--${level}`}>
                          {level === 'out' ? 'Out of stock' : 'Low'}
                        </span>
                      )}
                    </td>
                    <td>
                      <form
                        className="stock-edit"
                        noValidate
                        onSubmit={(event) => {
                          event.preventDefault()
                          save(row)
                        }}
                      >
                        <input
                          inputMode="numeric"
                          value={draft}
                          onChange={(event) =>
                            setDrafts((current) => ({ ...current, [row.variantId]: event.target.value }))
                          }
                          aria-label={`New stock of ${label(row)}`}
                        />
                        <button
                          type="submit"
                          className="action-button"
                          disabled={busyId !== null || !changed}
                          aria-label={`Save stock of ${label(row)}`}
                        >
                          {busyId === row.variantId ? 'Saving…' : 'Save'}
                        </button>
                      </form>
                    </td>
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
