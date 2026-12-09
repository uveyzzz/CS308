/**
 * A typed quantity corrected to the nearest allowed value (SCRUM-51): below 1 becomes 1, above the
 * stock becomes the stock. When the stock is not known there is no upper limit (the backend still
 * checks it). Empty or not a number gives null.
 */
export function clampQuantity(text, max) {
  const digits = String(text).replace(/\D/g, '')
  if (!digits) return null
  const limit = Number.isFinite(max) ? Math.max(max, 1) : Infinity
  return Math.min(Math.max(Number(digits), 1), limit)
}
