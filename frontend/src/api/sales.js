import { saveBlob } from '../utils/download'
import { apiFetch, apiFetchFile } from './client'

// The sales manager's invoices: the list (SCRUM-63) and one invoice with its PDF (SCRUM-68).
// The product manager reads the same invoices under /api/admin/products (SCRUM-80): pass
// area 'products' instead of the default 'sales'.
// A row of the list looks like
// { invoiceId, invoiceNumber, issuedAt, orderId, customerName, customerEmail, totalAmount, orderStatus, type }
// type is 'SALE' or 'RETURN' (a refund, SCRUM-76); totalAmount is positive on both.

export const INVOICE_PAGE_SIZE = 20

/**
 * Invoices issued between two days, both included, newest first.
 * from and to are 'YYYY-MM-DD'; page starts at 0. type: 'SALE' or 'RETURN' for one kind, empty for both.
 * Errors: 400 with fieldErrors.from or fieldErrors.to when a date is missing, unreadable or the
 * end is before the start.
 */
export function fetchSalesInvoices({ from, to, type, page = 0, size = INVOICE_PAGE_SIZE, area = 'sales' }) {
  const params = new URLSearchParams({ from, to, page: String(page), size: String(size) })
  if (type) params.set('type', type)
  return apiFetch(`/api/admin/${area}/invoices?${params}`)
}

/**
 * One invoice by its id (SCRUM-68), the same shape a customer gets for their own order:
 * { invoiceId, invoiceNumber, issuedAt, orderId, customerName, customerEmail, customerTaxId,
 *   billingAddress, shippingAddress, cardLast4, lines: [{ productName, variantLabel, quantity,
 *   unitPrice, lineTotal }], totalAmount, type }. 404 if there is no such invoice.
 */
export function fetchSalesInvoice(invoiceId, area = 'sales') {
  return apiFetch(`/api/admin/${area}/invoices/${invoiceId}`)
}

/** Downloads the invoice's PDF as INV-....pdf. The endpoint needs the login token, so it is fetched first. */
export async function downloadSalesInvoicePdf(invoiceId, invoiceNumber, area = 'sales') {
  const pdf = await apiFetchFile(`/api/admin/${area}/invoices/${invoiceId}/pdf`)
  saveBlob(pdf, `${invoiceNumber}.pdf`)
}

// Prices and discounts (SCRUM-62). A row looks like
// { id, name, slug, categoryName, price, discountRate, finalPrice, totalStock, imageUrl }
// discountRate is in % (0 means no discount); finalPrice is what customers pay.

/** Every product customers can see, by name. */
export function fetchPricingProducts() {
  return apiFetch('/api/admin/sales/products')
}

/**
 * A new price for one product; its discount stays. Returns the updated row.
 * Errors: 400 with fieldErrors.price, 404 when the product was removed.
 */
export function changeProductPrice(productId, price) {
  return apiFetch(`/api/admin/sales/products/${productId}/price`, { method: 'PATCH', body: { price } })
}

/**
 * The same discount rate (%) on all given products; 0 removes the discount. Returns the updated rows.
 * Errors: 400 with fieldErrors.discountRate or fieldErrors.productIds, 404 when a product was removed.
 */
export function applyDiscount(productIds, discountRate) {
  return apiFetch('/api/admin/sales/products/discount', { method: 'POST', body: { productIds, discountRate } })
}

// Returns (SCRUM-66). A row looks like
// { returnId, orderId, customerName, customerEmail, productName, variantLabel, quantity,
//   refundAmount, reason, status, orderedAt, requestedAt, refundedAt }

/** Oldest first. open: true for returns that wait for the manager, false for finished ones, undefined for all. */
export function fetchReturns({ open, page = 0, size = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  if (open !== undefined) params.set('open', String(open))
  return apiFetch(`/api/admin/sales/returns?${params}`)
}

/**
 * Moves a return to 'APPROVED', 'REJECTED' or 'REFUNDED'. REFUNDED gives the stock and the money back.
 * Errors: 404 unknown return, 409 the step is not allowed from its current status.
 */
export function changeReturnStatus(returnId, status) {
  return apiFetch(`/api/admin/sales/returns/${returnId}`, { method: 'PATCH', body: { status } })
}

/**
 * Revenue and profit/loss between two days, both included (SCRUM-67). Returns
 * { from, to, totals: { revenue, refunds, cost, profit, orders }, days: [{ date, revenue, refunds, cost, profit, orders }] }
 * with one entry for every day of the range. Errors: 400 with fieldErrors.from / fieldErrors.to.
 */
export function fetchSalesReport({ from, to }) {
  const query = new URLSearchParams({ from, to })
  return apiFetch(`/api/admin/sales/report?${query}`)
}
