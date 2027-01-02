import { apiFetch } from './client'

// The product manager adds and removes products and categories (SCRUM-65).
// "Remove" never deletes a row: the backend marks it inactive, so old orders and invoices stay correct.

const BASE = '/api/admin/products'

/** Every product, removed ones too: { id, name, slug, categoryId, categoryName, price, finalPrice, active, totalStock } */
export function fetchAdminProducts() {
  return apiFetch(BASE)
}

/** product: the add-product form, with variants [{ size, color, stock }]. Answers { id, slug }. */
export function addProduct(product) {
  return apiFetch(BASE, { method: 'POST', body: product })
}

export function removeProduct(productId) {
  return apiFetch(`${BASE}/${productId}`, { method: 'DELETE' })
}

/** Every category, removed ones too: { id, name, slug, parentId, active } */
export function fetchAdminCategories() {
  return apiFetch(`${BASE}/categories`)
}

/** category: { name, description, parentId } with parentId null for a top-level category. */
export function addCategory(category) {
  return apiFetch(`${BASE}/categories`, { method: 'POST', body: category })
}

/** The backend answers 409 while the category still has products or subcategories. */
export function removeCategory(categoryId) {
  return apiFetch(`${BASE}/categories/${categoryId}`, { method: 'DELETE' })
}

/**
 * Adds the full path to each category, e.g. "Women › Tops", so two "Tops" can be told apart,
 * and sorts by it so subcategories come right after their parent.
 */
export function withPaths(categories) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  function pathOf(category) {
    const parent = byId.get(category.parentId)
    return parent ? `${pathOf(parent)} › ${category.name}` : category.name
  }
  return categories
    .map((c) => ({ ...c, path: pathOf(c) }))
    .sort((a, b) => a.path.localeCompare(b.path))
}

/**
 * Every size and colour with its stock (SCRUM-70):
 * { productId, productName, productActive, variantId, size, color, sku, stock }
 */
export function fetchStock() {
  return apiFetch(`${BASE}/stock`)
}

/**
 * Sets a variant's stock. expectedStock is the value shown on the page: if an order changed the stock
 * in the meantime, the backend answers 409 with the current value instead of overwriting the order.
 * Answers { variantId, stock }.
 */
export function setVariantStock(variantId, stock, expectedStock) {
  return apiFetch(`${BASE}/variants/${variantId}/stock`, { method: 'PATCH', body: { stock, expectedStock } })
}
