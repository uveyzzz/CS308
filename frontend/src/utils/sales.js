/**
 * How many units of a product were sold, as shown on cards and on the product page.
 * The "Most popular" sort orders by this number, so showing it explains the order.
 * Returns null when the API did not send a count, so nothing is shown.
 */
export function formatSold(salesCount) {
  if (salesCount == null) return null
  const count = Number(salesCount)
  if (count <= 0) return 'No sales yet'
  return `${count.toLocaleString('en-US')} sold`
}
