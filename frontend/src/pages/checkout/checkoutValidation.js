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
  }
}
