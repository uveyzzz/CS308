import { apiFetch, apiFetchFile } from './client'

// The logged-in customer's order history (SCRUM-39). An order looks like
// { id, status, totalAmount, createdAt, deliveredAt, shippingAddress, invoiceNumber,
//   items: [{ variantId, productName, variantLabel, quantity, unitPrice, lineTotal }] }
// The backend takes the customer from the token, so there is no user id here.

export const ORDER_PAGE_SIZE = 10

/**
 * Places the order (SCRUM-37). body: { items: [{ variantId, quantity }], shippingAddress,
 * billingAddress, cardNumber }. Answers 201 with
 * { id, status, totalAmount, cardLast4, createdAt, items, invoiceId, invoiceNumber }.
 * Errors: 400 field errors, 402 payment declined (bank's reason), 404 unknown variant,
 * 409 not enough stock (names the product).
 */
export function placeOrder(body) {
  return apiFetch('/api/orders', { method: 'POST', body })
}

/**
 * The order's invoice as JSON (SCRUM-36):
 * { invoiceId, invoiceNumber, issuedAt, orderId, customerName, customerEmail, billingAddress,
 *   shippingAddress, cardLast4, lines: [{ productName, variantLabel, quantity, unitPrice, lineTotal }],
 *   totalAmount }
 */
export function fetchInvoice(orderId) {
  return apiFetch(`/api/orders/${orderId}/invoice`)
}

/** Newest first. page starts at 0. */
export function fetchMyOrders({ page = 0, size = ORDER_PAGE_SIZE } = {}) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiFetch(`/api/orders/mine?${params}`)
}

/**
 * Cancels the customer's own order (SCRUM-61). Answers { id, status, deliveredAt }.
 * Errors: 404 not the customer's order, 409 no longer processing (the message says why).
 */
export function cancelOrder(orderId) {
  return apiFetch(`/api/orders/${orderId}/cancel`, { method: 'POST' })
}

/**
 * Downloads the order's invoice PDF (SCRUM-36) as INV-....pdf. The PDF endpoint needs the login
 * token, which a plain link cannot send, so the file is fetched first and then saved.
 */
export async function downloadInvoicePdf(orderId, invoiceNumber) {
  const pdf = await apiFetchFile(`/api/orders/${orderId}/invoice/pdf`)
  const url = URL.createObjectURL(pdf)
  const link = document.createElement('a')
  link.href = url
  link.download = `${invoiceNumber}.pdf`
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before the address is released.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
