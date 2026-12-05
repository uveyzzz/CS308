import { describe, expect, it } from 'vitest'
import {
  cardDigits,
  formatCardNumber,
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
  cardHolder: 'Ada Lovelace',
  cardNumber: '4111 1111 1111 1111',
  expiry: '12/28',
  cvv: '123',
}

describe('validateCheckout', () => {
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
