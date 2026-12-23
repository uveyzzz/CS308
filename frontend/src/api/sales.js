import { apiFetch } from './client'

// The sales manager's invoices (SCRUM-63). A row of the list looks like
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
