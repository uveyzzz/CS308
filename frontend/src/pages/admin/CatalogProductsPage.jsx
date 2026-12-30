import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { addProduct, fetchAdminCategories, fetchAdminProducts, removeProduct, withPaths } from '../../api/catalogAdmin'
import FormField from '../../components/FormField'
import { formatPrice } from '../../utils/money'
import './catalog-admin.css'

const EMPTY_VARIANT = { size: '', color: '', stock: '0' }

const EMPTY_FORM = {
  categoryId: '',
  name: '',
  price: '',
  mainImageUrl: '',
  description: '',
  model: '',
  serialNumber: '',
  material: '',
  fit: '',
  careInstructions: '',
  warrantyStatus: '',
  distributorName: '',
  distributorContact: '',
  variants: [EMPTY_VARIANT],
}

/**
 * Products tab of product management (SCRUM-65): every product with its stock, a form to add
 * one with its variants, and a Remove button. A removed product stays in the list, marked
 * Removed, because it is only hidden from the shop.
 */
export default function CatalogProductsPage() {
  const [products, setProducts] = useState({ rows: [], loading: true, error: null })
  const [categories, setCategories] = useState([])
  const [reloads, setReloads] = useState(0)
  const [notice, setNotice] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [formOpen, setFormOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchAdminProducts(), fetchAdminCategories()])
      .then(([rows, categoryRows]) => {
        if (cancelled) return
        setProducts({ rows, loading: false, error: null })
        setCategories(withPaths(categoryRows).filter((c) => c.active))
      })
      .catch((error) => {
        if (!cancelled) setProducts({ rows: [], loading: false, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function remove(product) {
    if (!window.confirm(`Remove "${product.name}" from the shop? Past orders and invoices keep it.`)) return
    setBusyId(product.id)
    setNotice(null)
    try {
      await removeProduct(product.id)
      setNotice({ kind: 'success', text: `"${product.name}" was removed from the shop.` })
    } catch (error) {
      setNotice({ kind: 'error', text: `"${product.name}" could not be removed: ${error.message}` })
    } finally {
      setBusyId(null)
      setReloads((n) => n + 1)
    }
  }

  function added(name) {
    setFormOpen(false)
    setNotice({ kind: 'success', text: `"${name}" was added to the shop.` })
    setReloads((n) => n + 1)
  }

  const { rows, loading, error } = products

  return (
    <div className="catalog-admin">
      <div className="admin-toolbar">
        <p className="admin-intro">Add products with their sizes and colours, or remove them from the shop.</p>
        {!formOpen && (
          <button type="button" className="button" onClick={() => { setFormOpen(true); setNotice(null) }}>
            Add product
          </button>
        )}
      </div>

      <div aria-live="polite">
        {notice && (
          <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`notice notice-${notice.kind}`}>
            {notice.text}
          </p>
        )}
      </div>

      {formOpen && <ProductForm categories={categories} onAdded={added} onCancel={() => setFormOpen(false)} />}

      {loading && <p role="status">Loading products…</p>}
      {error && (
        <p className="form-error" role="alert">
          Could not load the products: {error}
        </p>
      )}
      {!loading && !error && rows.length === 0 && <p className="empty-state">No products yet.</p>}

      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Category</th>
                <th scope="col" className="num">Price</th>
                <th scope="col" className="num">Stock</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} aria-label={p.name} className={p.active ? undefined : 'row-removed'}>
                  <td>
                    {p.active ? <Link to={`/product/${p.slug}`}>{p.name}</Link> : p.name}
                    <span className="cell-sub">ID {p.id}</span>
                  </td>
                  <td>{p.categoryName}</td>
                  <td className="num">
                    {formatPrice(p.finalPrice)}
                    {Number(p.finalPrice) !== Number(p.price) && (
                      <span className="cell-sub">was {formatPrice(p.price)}</span>
                    )}
                  </td>
                  <td className="num">{p.totalStock}</td>
                  <td>
                    <span className={`status ${p.active ? 'status--active' : 'status--removed'}`}>
                      {p.active ? 'Active' : 'Removed'}
                    </span>
                  </td>
                  <td>
                    {p.active && (
                      <button
                        type="button"
                        className="action-button"
                        aria-label={`Remove ${p.name}`}
                        disabled={busyId !== null}
                        onClick={() => remove(p)}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

/** The add-product form. Shows the backend's message under the field it is about. */
function ProductForm({ categories, onAdded, onCancel }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [saving, setSaving] = useState(false)

  function set(field) {
    return (event) => setForm((f) => ({ ...f, [field]: event.target.value }))
  }

  function setVariant(index, field, value) {
    setForm((f) => ({ ...f, variants: f.variants.map((v, i) => (i === index ? { ...v, [field]: value } : v)) }))
  }

  function addVariantRow() {
    setForm((f) => ({ ...f, variants: [...f.variants, EMPTY_VARIANT] }))
  }

  function removeVariantRow(index) {
    setForm((f) => ({ ...f, variants: f.variants.filter((_, i) => i !== index) }))
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    setFormError(null)
    try {
      await addProduct({
        ...form,
        categoryId: form.categoryId === '' ? null : Number(form.categoryId),
        price: form.price === '' ? null : form.price,
        variants: form.variants.map((v) => ({ ...v, stock: Number(v.stock) })),
      })
      onAdded(form.name.trim())
    } catch (error) {
      setErrors(error.fieldErrors ?? {})
      setFormError(error.message)
    } finally {
      setSaving(false)
    }
  }

  // Errors on the variants come back as "variants" or "variants[1].stock".
  const variantError = Object.entries(errors).find(([key]) => key.startsWith('variants'))?.[1]

  return (
    <form className="catalog-form" onSubmit={submit} noValidate aria-label="Add product">
      <h2>New product</h2>
      {formError && (
        <p className="form-error" role="alert">
          {formError === 'Validation failed' ? 'Please fix the fields below.' : formError}
        </p>
      )}

      <div className="catalog-form-grid">
        <FormField label="Name" value={form.name} onChange={set('name')} error={errors.name} />
        <FormField label="Category" as="select" value={form.categoryId} onChange={set('categoryId')} error={errors.categoryId}>
          <option value="">Choose a category</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.path}
            </option>
          ))}
        </FormField>
        <FormField label="Price ($)" type="number" min="0.01" step="0.01" value={form.price} onChange={set('price')} error={errors.price} />
        <FormField
          label="Image URL (optional)"
          placeholder="https://… or /images/products/…"
          value={form.mainImageUrl}
          onChange={set('mainImageUrl')}
          error={errors.mainImageUrl}
        />
        <FormField label="Model" value={form.model} onChange={set('model')} error={errors.model} />
        <FormField label="Serial number" value={form.serialNumber} onChange={set('serialNumber')} error={errors.serialNumber} />
        <FormField label="Warranty status" value={form.warrantyStatus} onChange={set('warrantyStatus')} error={errors.warrantyStatus} />
        <FormField label="Distributor" value={form.distributorName} onChange={set('distributorName')} error={errors.distributorName} />
        <FormField label="Distributor contact (optional)" value={form.distributorContact} onChange={set('distributorContact')} error={errors.distributorContact} />
        <FormField label="Material (optional)" value={form.material} onChange={set('material')} error={errors.material} />
        <FormField label="Fit (optional)" value={form.fit} onChange={set('fit')} error={errors.fit} />
      </div>
      <FormField label="Description" as="textarea" rows={3} value={form.description} onChange={set('description')} error={errors.description} />
      <FormField label="Care instructions (optional)" as="textarea" rows={2} value={form.careInstructions} onChange={set('careInstructions')} error={errors.careInstructions} />

      <fieldset className="variant-rows">
        <legend>Sizes and colours</legend>
        {form.variants.map((v, i) => (
          <div className="variant-row" key={i} role="group" aria-label={`Variant ${i + 1}`}>
            <FormField label="Size" value={v.size} onChange={(e) => setVariant(i, 'size', e.target.value)} />
            <FormField label="Colour" value={v.color} onChange={(e) => setVariant(i, 'color', e.target.value)} />
            <FormField label="Stock" type="number" min="0" step="1" value={v.stock} onChange={(e) => setVariant(i, 'stock', e.target.value)} />
            {form.variants.length > 1 && (
              <button type="button" className="action-button" aria-label={`Remove variant ${i + 1}`} onClick={() => removeVariantRow(i)}>
                Remove
              </button>
            )}
          </div>
        ))}
        {variantError && <p className="form-error">{variantError}</p>}
        <button type="button" className="action-button" onClick={addVariantRow}>
          Add size / colour
        </button>
      </fieldset>

      <div className="catalog-form-actions">
        <button type="button" className="button button-secondary" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Saving…' : 'Add product'}
        </button>
      </div>
    </form>
  )
}
