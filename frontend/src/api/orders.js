import { apiFetch, apiFetchFile } from './client'

// The logged-in customer's order history (SCRUM-39). An order looks like
// { id, status, totalAmount, createdAt, deliveredAt, shippingAddress, invoiceNumber,
//   items: [{ variantId, productName, variantLabel, quantity, unitPrice, lineTotal }] }
// The backend takes the customer from the token, so there is no user id here.

export const ORDER_PAGE_SIZE = 10

/** Newest first. page starts at 0. */
export function fetchMyOrders({ page = 0, size = ORDER_PAGE_SIZE } = {}) {
  const params = new URLSearchParams({ page: String(page), size: String(size) })
  return apiFetch(`/api/orders/mine?${params}`)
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
