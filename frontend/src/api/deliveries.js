import { apiFetch } from './client'

// The product manager's delivery list and order status (SCRUM-40). A row looks like
// { deliveryId, orderId, customerId, productId, productName, variantLabel, quantity, totalPrice,
//   deliveryAddress, status, completed, orderedAt }

export const DELIVERY_PAGE_SIZE = 20

/** completed: false = not delivered yet, true = delivered, undefined = both. page starts at 0. */
export function fetchDeliveries({ completed, page = 0, size = DELIVERY_PAGE_SIZE } = {}) {
  const params = new URLSearchParams()
  if (completed !== undefined) params.set('completed', String(completed))
  params.set('page', String(page))
  params.set('size', String(size))
  return apiFetch(`/api/admin/products/deliveries?${params}`)
}

/** Moves an order one step: PROCESSING -> IN_TRANSIT -> DELIVERED. The backend answers 409 otherwise. */
export function changeOrderStatus(orderId, status) {
  return apiFetch(`/api/admin/products/orders/${orderId}/status`, { method: 'PATCH', body: { status } })
}
