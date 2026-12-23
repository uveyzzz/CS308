import { saveBlob } from '../utils/download'
import { apiFetch, apiFetchFile } from './client'

// The sales manager's invoices: the list (SCRUM-63) and one invoice with its PDF (SCRUM-68).
// A row of the list looks like
// { invoiceId, invoiceNumber, issuedAt, orderId, customerName, customerEmail, totalAmount, orderStatus }

export const INVOICE_PAGE_SIZE = 20

/**
 * Invoices issued between two days, both included, newest first.
 * from and to are 'YYYY-MM-DD'; page starts at 0.
 * Errors: 400 with fieldErrors.from or fieldErrors.to when a date is missing, unreadable or the
 * end is before the start.
 */
export function fetchSalesInvoices({ from, to, page = 0, size = INVOICE_PAGE_SIZE }) {
  const params = new URLSearchParams({ from, to, page: String(page), size: String(size) })
  return apiFetch(`/api/admin/sales/invoices?${params}`)
}

/**
 * One invoice by its id (SCRUM-68), the same shape a customer gets for their own order:
 * { invoiceId, invoiceNumber, issuedAt, orderId, customerName, customerEmail, customerTaxId,
 *   billingAddress, shippingAddress, cardLast4, lines: [{ productName, variantLabel, quantity,
 *   unitPrice, lineTotal }], totalAmount }. 404 if there is no such invoice.
 */
export function fetchSalesInvoice(invoiceId) {
  return apiFetch(`/api/admin/sales/invoices/${invoiceId}`)
}

/** Downloads the invoice's PDF as INV-....pdf. The endpoint needs the login token, so it is fetched first. */
export async function downloadSalesInvoicePdf(invoiceId, invoiceNumber) {
  const pdf = await apiFetchFile(`/api/admin/sales/invoices/${invoiceId}/pdf`)
  saveBlob(pdf, `${invoiceNumber}.pdf`)
}
