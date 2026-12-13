// Form checks for the checkout page (SCRUM-37). They match the backend's rules for
// POST /api/orders (PlaceOrderRequest), so a valid form is not rejected with a 400:
//   shipping and billing address: required, at most 500 characters
//   card number: 13 to 19 digits
// Expiry date and CVV are never sent to the backend. They are only checked here.
// There is no Luhn check here on purpose: the mock bank does that and answers with
// "Invalid card number" (402), which the demo shows.

export const ADDRESS_MAX_LENGTH = 500

/** "4111 1111-1111 1111" -> "4111111111111111". Only spaces and dashes are removed. */
export function cardDigits(cardNumber) {
  return cardNumber.replace(/[\s-]/g, '')
}

/** "4111111111111111" -> "4111 1111 1111 1111", for showing what the customer typed. */
export function formatCardNumber(cardNumber) {
  return cardDigits(cardNumber)
    .replace(/(.{4})/g, '$1 ')
    .trim()
}

/**
 * "MM/YY" or "MMYY" -> { month, year } with a four-digit year, or null if it is not a date.
 */
export function parseExpiry(expiry) {
  const match = /^(0[1-9]|1[0-2])\s*\/?\s*([0-9]{2})$/.exec(expiry.trim())
  if (!match) return null
  return { month: Number(match[1]), year: 2000 + Number(match[2]) }
}

/** A card is valid until the last day of its expiry month. */
export function isExpired({ month, year }, today) {
  const thisYear = today.getFullYear()
  const thisMonth = today.getMonth() + 1
  return year < thisYear || (year === thisYear && month < thisMonth)
}

function checkAddress(value, name) {
  const trimmed = value.trim()
  if (!trimmed) return `${name} is required`
  if (trimmed.length > ADDRESS_MAX_LENGTH) return `${name} must be at most ${ADDRESS_MAX_LENGTH} characters`
  return null
}

/**
 * Returns { field: message } for every field with a problem; an empty object means valid.
 * values: { shippingAddress, sameAsShipping, billingAddress, cardHolder, cardNumber, expiry, cvv }
 */
export function validateCheckout(values, today = new Date()) {
  const errors = {}

  const shipping = checkAddress(values.shippingAddress, 'Shipping address')
  if (shipping) errors.shippingAddress = shipping

  if (!values.sameAsShipping) {
    const billing = checkAddress(values.billingAddress, 'Billing address')
    if (billing) errors.billingAddress = billing
  }

  // Every invoice carries the customer's tax ID (SCRUM-59). Spaces are allowed while typing.
  const taxId = onlyDigitsAndSpaces(values.taxId ?? '')
  if (!taxId) errors.taxId = 'Tax ID is required'
  else if (!/^[0-9]{10,11}$/.test(taxId)) errors.taxId = 'Tax ID must be 10 or 11 digits'

  if (!values.cardHolder.trim()) errors.cardHolder = 'Card holder name is required'

  const digits = cardDigits(values.cardNumber)
  if (!digits) errors.cardNumber = 'Card number is required'
  else if (!/^[0-9]{13,19}$/.test(digits)) errors.cardNumber = 'Card number must be 13 to 19 digits'

  if (!values.expiry.trim()) {
    errors.expiry = 'Expiry date is required'
  } else {
    const expiry = parseExpiry(values.expiry)
    if (!expiry) errors.expiry = 'Use the format MM/YY'
    else if (isExpired(expiry, today)) errors.expiry = 'This card has expired'
  }

  if (!/^[0-9]{3,4}$/.test(values.cvv.trim())) errors.cvv = 'CVV must be 3 or 4 digits'

  return errors
}

/**
 * The body for POST /api/orders. Only the card number leaves the browser; the card holder,
 * expiry date and CVV do not.
 */
export function orderRequest(values, items) {
  const shippingAddress = values.shippingAddress.trim()
  return {
    items: items.map(({ variantId, quantity }) => ({ variantId, quantity })),
    shippingAddress,
    billingAddress: values.sameAsShipping ? shippingAddress : values.billingAddress.trim(),
    cardNumber: cardDigits(values.cardNumber),
    taxId: onlyDigitsAndSpaces(values.taxId ?? ''),
  }
}

/** The tax ID as sent: spaces removed, anything else left for the check to reject. */
function onlyDigitsAndSpaces(text) {
  return text.replace(/\s/g, '')
}

// ---------------------------------------------------------------------------------------------
// Formatting while typing (SCRUM-50). Every keystroke, paste and browser autofill goes through
// these, so the fields can only hold what the checks above accept. They are pure functions:
// the page passes in what the input holds now (and what it held before, to tell typing from
// deleting) and puts the result back.

export const CARD_MAX_DIGITS = 19
export const CVV_MAX_DIGITS = 4

function onlyDigits(text) {
  return text.replace(/\D/g, '')
}

/** Where the caret goes in `formatted` so that it sits after `digitsBefore` digits. */
function caretAfterDigits(formatted, digitsBefore) {
  if (digitsBefore <= 0) return 0
  let seen = 0
  for (let i = 0; i < formatted.length; i += 1) {
    if (/\d/.test(formatted[i])) seen += 1
    if (seen === digitsBefore) return i + 1
  }
  return formatted.length
}

/**
 * Card number while typing: digits only, at most 19, grouped in fours.
 * Returns { value, caret } so the caret stays where the customer was typing.
 * Backspace right after a space deletes the digit before it instead of the (re-added) space.
 *   formatCardInput('41111111', 8)            -> { value: '4111 1111', caret: 9 }
 *   formatCardInput('41111111', 4, '4111 1111') -> { value: '4111 111', caret: 3 }
 */
export function formatCardInput(raw, caret = raw.length, previous = '') {
  let digits = onlyDigits(raw)
  let digitsBefore = onlyDigits(raw.slice(0, caret)).length
  const deletedOnlyASpace = raw.length < previous.length && digits === onlyDigits(previous)
  if (deletedOnlyASpace && digitsBefore > 0) {
    digits = digits.slice(0, digitsBefore - 1) + digits.slice(digitsBefore)
    digitsBefore -= 1
  }
  digits = digits.slice(0, CARD_MAX_DIGITS)
  const value = digits.replace(/(\d{4})(?=\d)/g, '$1 ')
  return { value, caret: caretAfterDigits(value, Math.min(digitsBefore, digits.length)) }
}

/**
 * Expiry date while typing, always shown as MM/YY:
 *   '1228' -> '12/28'   '12' -> '12/' (the "/" is added for you)   '5' -> '05/'
 *   '1/28' -> '01/28'   '12/2028' (paste or autofill) -> '12/28'   letters are ignored
 * When the customer deletes the "/", it stays deleted ('12/' -> '12'), so backspace works.
 */
export function formatExpiryInput(raw, previous = '') {
  const deleting = raw.length < previous.length
  const parts = raw.split('/')
  let month
  let year

  if (parts.length > 1) {
    month = onlyDigits(parts[0])
    if (month.length === 1) month = `0${month}`
    month = month.slice(0, 2)
    year = onlyDigits(parts.slice(1).join(''))
    // A four-digit year (12/2028) keeps its last two digits.
    year = year.length >= 4 ? year.slice(2, 4) : year.slice(0, 2)
  } else {
    let digits = onlyDigits(raw)
    // MMYYYY without a slash, as some autofill sends it: 122028 -> 12/28.
    if (digits.length === 6 && digits.slice(2, 4) === '20') digits = digits.slice(0, 2) + digits.slice(4)
    // No month starts with 2 to 9 as its first of two digits, so "5" can only mean May,
    // and "13" can only mean January followed by the first digit of the year.
    if (/^[2-9]/.test(digits) || /^1[3-9]/.test(digits)) digits = `0${digits}`
    // "00" is not a month: keep only the first 0 so the customer can go on with 1 to 9.
    if (digits.startsWith('00')) digits = `0${digits.slice(2)}`
    month = digits.slice(0, 2)
    year = digits.slice(2, 4)
  }

  if (month.length < 2) return month
  if (!year) return deleting && parts.length === 1 ? month : `${month}/`
  return `${month}/${year}`
}

/** CVV while typing: digits only, at most four. */
export function formatCvvInput(raw) {
  return onlyDigits(raw).slice(0, CVV_MAX_DIGITS)
}

// ---------------------------------------------------------------------------------------------
// Names of the fields as the form shows them, in the order they appear (SCRUM-49). Used to tell
// the customer next to the Pay button which fields still need fixing.

export const FIELD_LABELS = {
  shippingAddress: 'Shipping address',
  billingAddress: 'Billing address',
  taxId: 'Tax ID',
  cardHolder: 'Name on card',
  cardNumber: 'Card number',
  expiry: 'Expiry date',
  cvv: 'CVV',
}

/** "Check the highlighted fields: Expiry date and CVV." for the fields that have errors. */
export function describeFieldErrors(errors) {
  const labels = Object.keys(FIELD_LABELS)
    .filter((field) => errors[field])
    .map((field) => FIELD_LABELS[field])
  if (labels.length === 0) return null
  const list = labels.length === 1 ? labels[0] : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`
  return `Check the highlighted ${labels.length === 1 ? 'field' : 'fields'}: ${list}.`
}
