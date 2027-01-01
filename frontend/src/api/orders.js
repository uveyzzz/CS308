import { saveBlob } from '../utils/download'
import { apiFetch, apiFetchFile } from './client'

// The logged-in customer's order history (SCRUM-39). An order looks like
// { id, status, totalAmount, createdAt, deliveredAt, shippingAddress, invoiceNumber,
//   items: [{ orderItemId, variantId, productName, variantLabel, quantity, unitPrice, lineTotal,
//             returnableQuantity, returns: [{ id, orderItemId, quantity, status, refundAmount,
//             requestedAt, refundedAt, invoiceNumber }] }] }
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
 * Cancels the customer's own order and refunds the card (SCRUM-61, SCRUM-79). Answers { id, status, deliveredAt }.
 * Errors: 404 not the customer's order, 409 no longer processing (the message says why).
 */
export function cancelOrder(orderId) {
  return apiFetch(`/api/orders/${orderId}/cancel`, { method: 'POST' })
}

/**
 * Asks to return some items of one line of a delivered order (SCRUM-66). Answers 201 with the new
 * return. Errors: 400 fieldErrors.quantity, 404 not the customer's order, 409 not delivered, older
 * than 30 days or nothing left to return (the message says why).
 */
export function requestReturn(orderId, { orderItemId, quantity, reason }) {
  return apiFetch(`/api/orders/${orderId}/returns`, { method: 'POST', body: { orderItemId, quantity, reason } })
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

/** Downloads the invoice of a refund as RET-....pdf (SCRUM-76). 404 until the return is refunded. */
export async function downloadReturnInvoicePdf(orderId, returnId, invoiceNumber) {
  const pdf = await apiFetchFile(`/api/orders/${orderId}/returns/${returnId}/invoice/pdf`)
  saveBlob(pdf, `${invoiceNumber}.pdf`)
}
