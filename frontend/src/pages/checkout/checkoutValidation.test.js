import { describe, expect, it } from 'vitest'
import {
  cardDigits,
  describeFieldErrors,
  formatCardInput,
  formatCardNumber,
  formatCvvInput,
  formatExpiryInput,
  isExpired,
  orderRequest,
  parseExpiry,
  validateCheckout,
} from './checkoutValidation'

// A fixed "today" so the expiry checks do not depend on when the tests run.
const TODAY = new Date(2026, 11, 5) // 5 December 2026

const VALID = {
  shippingAddress: 'Orta Mah. Üniversite Cad. 27, Tuzla, Istanbul',
  sameAsShipping: true,
  billingAddress: '',
  taxId: '12345678901',
  cardHolder: 'Ada Lovelace',
  cardNumber: '4111 1111 1111 1111',
  expiry: '12/28',
  cvv: '123',
}

describe('validateCheckout', () => {
  // SCRUM-59: no invoice without a tax ID.
  it('needs a tax ID of 10 or 11 digits', () => {
    expect(validateCheckout({ ...VALID, taxId: '' }, TODAY).taxId).toBe('Tax ID is required')
    expect(validateCheckout({ ...VALID, taxId: '123' }, TODAY).taxId).toBe('Tax ID must be 10 or 11 digits')
    expect(validateCheckout({ ...VALID, taxId: '12345abcde' }, TODAY).taxId).toBe('Tax ID must be 10 or 11 digits')
    expect(validateCheckout({ ...VALID, taxId: '123 456 7890' }, TODAY)).toEqual({})
  })

  it('accepts a complete form', () => {
    expect(validateCheckout(VALID, TODAY)).toEqual({})
  })

  it('requires the shipping address and uses the backend message', () => {
    expect(validateCheckout({ ...VALID, shippingAddress: '   ' }, TODAY)).toEqual({
      shippingAddress: 'Shipping address is required',
    })
  })

  it('allows 500 characters in an address but not 501, like the backend', () => {
    expect(validateCheckout({ ...VALID, shippingAddress: 'a'.repeat(500) }, TODAY)).toEqual({})
    expect(validateCheckout({ ...VALID, shippingAddress: 'a'.repeat(501) }, TODAY).shippingAddress).toBe(
      'Shipping address must be at most 500 characters',
    )
  })

  it('checks the billing address only when it is not the same as shipping', () => {
    expect(validateCheckout({ ...VALID, billingAddress: '' }, TODAY)).toEqual({})
    expect(validateCheckout({ ...VALID, sameAsShipping: false, billingAddress: '' }, TODAY)).toEqual({
      billingAddress: 'Billing address is required',
    })
  })

  it('requires the name on the card', () => {
    expect(validateCheckout({ ...VALID, cardHolder: ' ' }, TODAY).cardHolder).toBe('Card holder name is required')
  })

  it('accepts card numbers of 13 to 19 digits, with spaces or dashes', () => {
    expect(validateCheckout({ ...VALID, cardNumber: '4222222222222' }, TODAY)).toEqual({})
    expect(validateCheckout({ ...VALID, cardNumber: '4111-1111-1111-1111-111' }, TODAY)).toEqual({})
  })

  it('rejects card numbers that are too short, too long or not numeric', () => {
    for (const cardNumber of ['411111111111', '41111111111111111111', '4111 1111 1111 111a']) {
      expect(validateCheckout({ ...VALID, cardNumber }, TODAY).cardNumber).toBe('Card number must be 13 to 19 digits')
    }
    expect(validateCheckout({ ...VALID, cardNumber: '' }, TODAY).cardNumber).toBe('Card number is required')
  })

  it('leaves the Luhn check to the bank, so the demo card with a wrong digit reaches it', () => {
    expect(validateCheckout({ ...VALID, cardNumber: '4111 1111 1111 1112' }, TODAY)).toEqual({})
  })

  it('needs the expiry date as MM/YY and refuses expired cards', () => {
    expect(validateCheckout({ ...VALID, expiry: '' }, TODAY).expiry).toBe('Expiry date is required')
    expect(validateCheckout({ ...VALID, expiry: '13/28' }, TODAY).expiry).toBe('Use the format MM/YY')
    expect(validateCheckout({ ...VALID, expiry: '2028-12' }, TODAY).expiry).toBe('Use the format MM/YY')
    expect(validateCheckout({ ...VALID, expiry: '11/26' }, TODAY).expiry).toBe('This card has expired')
  })

  it('accepts a card that expires this month', () => {
    expect(validateCheckout({ ...VALID, expiry: '12/26' }, TODAY)).toEqual({})
  })

  it('needs a CVV of 3 or 4 digits', () => {
    expect(validateCheckout({ ...VALID, cvv: '1234' }, TODAY)).toEqual({})
    for (const cvv of ['', '12', '12345', 'abc']) {
      expect(validateCheckout({ ...VALID, cvv }, TODAY).cvv).toBe('CVV must be 3 or 4 digits')
    }
  })

  it('reports every problem at once', () => {
    const empty = { ...VALID, shippingAddress: '', cardHolder: '', cardNumber: '', expiry: '', cvv: '' }
    expect(Object.keys(validateCheckout(empty, TODAY)).sort()).toEqual([
      'cardHolder',
      'cardNumber',
      'cvv',
      'expiry',
      'shippingAddress',
    ])
  })
})

describe('card helpers', () => {
  it('cardDigits removes spaces and dashes only', () => {
    expect(cardDigits(' 4111-1111 1111 1111 ')).toBe('4111111111111111')
    expect(cardDigits('4111.1111')).toBe('4111.1111')
  })

  it('formatCardNumber groups the digits by four', () => {
    expect(formatCardNumber('4111111111111111')).toBe('4111 1111 1111 1111')
    expect(formatCardNumber('4111-1111-1111-1111-111')).toBe('4111 1111 1111 1111 111')
  })

  it('parseExpiry reads MM/YY and MMYY', () => {
    expect(parseExpiry('07/29')).toEqual({ month: 7, year: 2029 })
    expect(parseExpiry('0729')).toEqual({ month: 7, year: 2029 })
    expect(parseExpiry('7/29')).toBeNull()
  })

  it('isExpired compares by month', () => {
    expect(isExpired({ month: 12, year: 2026 }, TODAY)).toBe(false)
    expect(isExpired({ month: 11, year: 2026 }, TODAY)).toBe(true)
    expect(isExpired({ month: 1, year: 2027 }, TODAY)).toBe(false)
  })
})

describe('orderRequest', () => {
  const ITEMS = [
    { variantId: 7, productId: 2, name: 'Linen Shirt', size: 'M', color: 'White', price: 39.9, quantity: 2, maxStock: 5 },
  ]

  it('sends only the variant, quantity, addresses and card number', () => {
    expect(orderRequest({ ...VALID, shippingAddress: '  Tuzla  ' }, ITEMS)).toEqual({
      items: [{ variantId: 7, quantity: 2 }],
      shippingAddress: 'Tuzla',
      billingAddress: 'Tuzla',
      cardNumber: '4111111111111111',
      taxId: '12345678901',
    })
  })

  it('sends the separate billing address when it is not the same as shipping', () => {
    const body = orderRequest({ ...VALID, sameAsShipping: false, billingAddress: ' Kadıköy ' }, ITEMS)
    expect(body.billingAddress).toBe('Kadıköy')
  })

  it('never sends the expiry date, the CVV or the name on the card', () => {
    const body = JSON.stringify(orderRequest(VALID, ITEMS))
    expect(body).not.toContain('12/28')
    expect(body).not.toContain('"123"')
    expect(body).not.toContain('Ada Lovelace')
  })
})

// SCRUM-50: the card fields are formatted while the customer types.
describe('formatExpiryInput', () => {
  it.each([
    ['1228', '', '12/28'],
    ['1', '', '1'],
    ['12', '1', '12/'],
    ['12/2', '12/', '12/2'],
    ['12/282', '12/28', '12/28'],
    ['5', '', '05/'],
    ['13', '1', '01/3'],
    ['00', '0', '0'],
    ['1/', '1', '01/'],
    ['1/28', '', '01/28'],
    ['12a/2b8', '', '12/28'],
  ])('typing %j (before: %j) shows %j', (raw, previous, shown) => {
    expect(formatExpiryInput(raw, previous)).toBe(shown)
  })

  it('reads a pasted or autofilled four-digit year', () => {
    expect(formatExpiryInput('12/2028')).toBe('12/28')
    expect(formatExpiryInput('12 / 2028')).toBe('12/28')
    expect(formatExpiryInput('122028')).toBe('12/28')
  })

  it('lets backspace delete the "/" instead of adding it back', () => {
    expect(formatExpiryInput('12', '12/')).toBe('12')
    expect(formatExpiryInput('1', '12')).toBe('1')
    expect(formatExpiryInput('12/', '12/2')).toBe('12/')
  })

  it('always produces something validateCheckout reads', () => {
    expect(validateCheckout({ ...VALID, expiry: formatExpiryInput('1228') }, TODAY)).toEqual({})
    expect(validateCheckout({ ...VALID, expiry: formatExpiryInput('12/2028') }, TODAY)).toEqual({})
  })
})

describe('formatCardInput', () => {
  it('groups the digits in fours while typing and keeps the caret at the end', () => {
    expect(formatCardInput('41111')).toEqual({ value: '4111 1', caret: 6 })
    expect(formatCardInput('4111111111111111')).toEqual({ value: '4111 1111 1111 1111', caret: 19 })
  })

  it('drops everything that is not a digit and stops at 19 digits', () => {
    expect(formatCardInput('4111-1111 abc').value).toBe('4111 1111')
    expect(formatCardInput('4'.repeat(25)).value).toBe('4444 4444 4444 4444 444')
  })

  it('keeps the caret after the same digit when typing in the middle', () => {
    // "4111 |111" + "9" typed at the caret
    expect(formatCardInput('4111 9111', 6, '4111 111')).toEqual({ value: '4111 9111', caret: 6 })
    // "411|1 111" + "9" moves the last digit into the next group
    expect(formatCardInput('41191 111', 4, '4111 111')).toEqual({ value: '4119 1111', caret: 4 })
  })

  it('deletes the digit before a space when backspace hits the space', () => {
    expect(formatCardInput('41111111', 4, '4111 1111')).toEqual({ value: '4111 111', caret: 3 })
  })
})

describe('formatCvvInput', () => {
  it('keeps only up to four digits', () => {
    expect(formatCvvInput('12a')).toBe('12')
    expect(formatCvvInput('12345')).toBe('1234')
    expect(formatCvvInput(' 123 ')).toBe('123')
  })
})

// SCRUM-49: the message next to the Pay button.
describe('describeFieldErrors', () => {
  it('names the fields in the order the form shows them', () => {
    expect(describeFieldErrors({ cvv: 'x', shippingAddress: 'x', expiry: 'x' })).toBe(
      'Check the highlighted fields: Shipping address, Expiry date and CVV.',
    )
    expect(describeFieldErrors({ cardNumber: 'x' })).toBe('Check the highlighted field: Card number.')
    expect(describeFieldErrors({})).toBeNull()
  })
})

