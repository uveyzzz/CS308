// Calendar days as 'YYYY-MM-DD', the format of <input type="date"> and of the backend's date filters.

/** The day of a Date on the user's clock, e.g. 2026-12-05. */
export function toDay(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** The day `days` days before `date` (0 is the same day). Counts calendar days, so a clock change does not shift it. */
export function daysBefore(date, days) {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  copy.setDate(copy.getDate() - days)
  return toDay(copy)
}

/** True for a real day written as YYYY-MM-DD (2026-02-30 is not one). */
export function isDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

/**
 * Checks a from-to range of days for a form: { from?, to? } with a message per field, empty when
 * the range is fine. Both days are needed and the end cannot come before the start.
 */
export function checkDayRange(from, to) {
  const errors = {}
  if (!isDay(from)) errors.from = 'Choose a start date'
  if (!isDay(to)) errors.to = 'Choose an end date'
  // YYYY-MM-DD strings sort like the days they name.
  if (!errors.from && !errors.to && to < from) errors.to = 'The end date cannot be before the start date'
  return errors
}
