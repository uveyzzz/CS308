import { useEffect, useState } from 'react'
import { addCategory, fetchAdminCategories, removeCategory, withPaths } from '../../api/catalogAdmin'
import FormField from '../../components/FormField'
import './catalog-admin.css'

const EMPTY_FORM = { name: '', description: '', parentId: '' }

/**
 * Categories tab of product management (SCRUM-65). A category can be added at the top or under
 * another one. Removing is refused by the backend (409) while the category still has products
 * or subcategories, and that message is shown as it is.
 */
export default function CatalogCategoriesPage() {
  const [state, setState] = useState({ rows: [], loading: true, error: null })
  const [reloads, setReloads] = useState(0)
  const [notice, setNotice] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchAdminCategories()
      .then((rows) => {
        if (!cancelled) setState({ rows: withPaths(rows), loading: false, error: null })
      })
      .catch((error) => {
        if (!cancelled) setState({ rows: [], loading: false, error: error.message })
      })
    return () => {
      cancelled = true
    }
  }, [reloads])

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    setNotice(null)
    try {
      await addCategory({
        name: form.name,
        description: form.description,
        parentId: form.parentId === '' ? null : Number(form.parentId),
      })
      setNotice({ kind: 'success', text: `"${form.name.trim()}" was added.` })
      setForm(EMPTY_FORM)
      setReloads((n) => n + 1)
    } catch (error) {
      setErrors(error.fieldErrors ?? {})
      if (!error.fieldErrors || Object.keys(error.fieldErrors).length === 0) {
        setNotice({ kind: 'error', text: `The category could not be added: ${error.message}` })
      }
    } finally {
      setSaving(false)
    }
  }

  async function remove(category) {
    if (!window.confirm(`Remove the category "${category.path}" from the shop?`)) return
    setBusyId(category.id)
    setNotice(null)
    try {
      await removeCategory(category.id)
      setNotice({ kind: 'success', text: `"${category.path}" was removed.` })
    } catch (error) {
      setNotice({ kind: 'error', text: `"${category.path}" could not be removed: ${error.message}` })
    } finally {
      setBusyId(null)
      setReloads((n) => n + 1)
    }
  }

  const { rows, loading, error } = state
  const activeRows = rows.filter((c) => c.active)

  return (
    <div className="catalog-admin">
      <p className="admin-intro">
        Removing a category hides it from the shop. Remove or move its products and subcategories first.
      </p>

      <div aria-live="polite">
        {notice && (
          <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`notice notice-${notice.kind}`}>
            {notice.text}
          </p>
        )}
      </div>

      <form className="catalog-form catalog-form-inline" onSubmit={submit} noValidate aria-label="Add category">
        <FormField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
        <FormField
          label="Under"
          as="select"
          value={form.parentId}
          onChange={(e) => setForm({ ...form, parentId: e.target.value })}
          error={errors.parentId}
        >
          <option value="">Top level</option>
          {activeRows.map((c) => (
            <option key={c.id} value={c.id}>
              {c.path}
            </option>
          ))}
        </FormField>
        <FormField
          label="Description (optional)"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          error={errors.description}
        />
        <button type="submit" className="button" disabled={saving}>
          {saving ? 'Saving…' : 'Add category'}
        </button>
      </form>

      {loading && <p role="status">Loading categories…</p>}
      {error && (
        <p className="form-error" role="alert">
          Could not load the categories: {error}
        </p>
      )}
      {!loading && !error && rows.length === 0 && <p className="empty-state">No categories yet.</p>}

      {rows.length > 0 && (
        <div className="table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">Address</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} aria-label={c.path} className={c.active ? undefined : 'row-removed'}>
                  <td>{c.path}</td>
                  <td className="nowrap">/category/{c.slug}</td>
                  <td>
                    <span className={`status ${c.active ? 'status--active' : 'status--removed'}`}>
                      {c.active ? 'Active' : 'Removed'}
                    </span>
                  </td>
                  <td>
                    {c.active && (
                      <button
                        type="button"
                        className="action-button"
                        aria-label={`Remove ${c.path}`}
                        disabled={busyId !== null}
                        onClick={() => remove(c)}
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
