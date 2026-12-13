import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCart } from '../api/cart'
import { placeOrder } from '../api/orders'
import { useAuth } from '../auth/authContext'
import { useCart } from '../cart/cartContext'
import { lineTotal } from '../cart/cartLogic'
import FormField from '../components/FormField'
import { formatPrice } from '../utils/money'
import {
  ADDRESS_MAX_LENGTH,
  describeFieldErrors,
  formatCardInput,
  formatCvvInput,
  formatExpiryInput,
  orderRequest,
  validateCheckout,
} from './checkout/checkoutValidation'
import OrderConfirmation from './checkout/OrderConfirmation'
import './cart.css'
import './checkout/checkout.css'

// Field errors from the backend (400) that have a field on this form.
const FORM_FIELDS = ['shippingAddress', 'billingAddress', 'taxId', 'cardNumber']

/**
 * Checkout (SCRUM-37, requirements 4 and 15). Logged-out users never get here: ProtectedRoute
 * sends them to the login page first, and their guest cart is merged into their saved cart.
 *
 * 1. Order summary from the cart.
 * 2. Shipping address, filled in from the profile's home address. Billing is "same as shipping"
 *    unless the profile has a different billing address (SCRUM-52): then it starts unticked and
 *    filled in. A change here is only for this order; the profile stays as it is.
 * 3. Tax ID, required because every invoice carries it (SCRUM-59). Filled in from the profile;
 *    the backend saves what is sent here to the profile for next time.
 * 4. Card form. Only the card number is sent; expiry and CVV are only checked here (validation
 *    rules in checkoutValidation.js) and are never stored anywhere.
 * 5. POST /api/orders. The Pay button is disabled while it runs, so an order is never sent twice.
 *    - 402 the bank declined: the bank's reason is shown and the cart is kept.
 *    - 409 not enough stock / 404 product no longer sold: the message names the product, the cart is kept.
 *    - 400 field errors are shown next to their fields.
 * 6. On success the cart is emptied and the invoice is shown (OrderConfirmation).
 */
export default function CheckoutPage() {
  const { user } = useAuth()
  const { items, count, subtotal, clearCart } = useCart()
  const [values, setValues] = useState(() => {
    const sameAsShipping = !user.billingAddress || user.billingAddress === user.homeAddress
    return {
      shippingAddress: user.homeAddress ?? '',
      sameAsShipping,
      billingAddress: sameAsShipping ? '' : user.billingAddress,
      taxId: user.taxId ?? '',
      cardHolder: user.fullName ?? '',
      cardNumber: '',
      expiry: '',
      cvv: '',
    }
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [failure, setFailure] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [order, setOrder] = useState(null)
  // A second click can land before React re-renders the disabled button; this stops it too.
  const sending = useRef(false)

  // Right after a page refresh the customer's saved cart (SCRUM-24) is still on its way, so an
  // empty cart may only mean "not loaded yet". Ask the backend once before saying it is empty.
  const isCustomer = user.role === 'CUSTOMER'
  const formRef = useRef(null)
  const cartLooksEmpty = isCustomer && items.length === 0 && !order
  const [emptyConfirmed, setEmptyConfirmed] = useState(false)
  useEffect(() => {
    if (!cartLooksEmpty || emptyConfirmed) return undefined
    let cancelled = false
    fetchCart()
      .then((lines) => {
        // Lines on the backend: keep waiting, the cart shows them in a moment.
        if (!cancelled && (!Array.isArray(lines) || lines.length === 0)) setEmptyConfirmed(true)
      })
      .catch(() => {
        if (!cancelled) setEmptyConfirmed(true)
      })
    return () => {
      cancelled = true
    }
  }, [cartLooksEmpty, emptyConfirmed])

  if (order) return <OrderConfirmation order={order} />

  if (!isCustomer) {
    return (
      <section className="checkout">
        <h1>Checkout</h1>
        <p>Staff accounts cannot place orders. Log in with a customer account to buy.</p>
        <Link to="/cart">Back to cart</Link>
      </section>
    )
  }

  if (items.length === 0 && !emptyConfirmed) {
    return (
      <section className="checkout">
        <h1>Checkout</h1>
        <p role="status">Loading your cart…</p>
      </section>
    )
  }

  if (items.length === 0) {
    return (
      <section className="checkout">
        <h1>Checkout</h1>
        <p>Your cart is empty.</p>
        <Link to="/products" className="primary-button">
          Browse products
        </Link>
      </section>
    )
  }

  function change(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
      setValues((current) => ({ ...current, [field]: value }))
    }
  }

  // SCRUM-50: the card fields are formatted while typing (grouped card number, MM/YY, digits-only
  // CVV); the rules are in checkoutValidation.js. The card number keeps the caret where it was.
  function changeCardNumber(event) {
    const input = event.target
    const { value, caret } = formatCardInput(input.value, input.selectionStart ?? input.value.length, values.cardNumber)
    setValues((current) => ({ ...current, cardNumber: value }))
    requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(caret, caret)
    })
  }

  function changeExpiry(event) {
    const expiry = formatExpiryInput(event.target.value, values.expiry)
    setValues((current) => ({ ...current, expiry }))
  }

  function changeCvv(event) {
    const cvv = formatCvvInput(event.target.value)
    setValues((current) => ({ ...current, cvv }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (sending.current) return
    setFailure(null)

    const errors = validateCheckout(values)
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      // SCRUM-49: say next to the Pay button what is wrong and take the customer to the first
      // marked field. Before, the message only appeared under that field, which could be far
      // above the button, so clicking Pay seemed to do nothing.
      setFailure({ text: describeFieldErrors(errors) })
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector('[aria-invalid="true"]')
        if (!first) return
        // Center it: scrolling only to the top edge leaves it under the sticky header.
        first.focus({ preventScroll: true })
        first.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      })
      return
    }

    sending.current = true
    setSubmitting(true)
    try {
      const placed = await placeOrder(orderRequest(values, items))
      // Forget the card details as soon as they are no longer needed.
      setValues((current) => ({ ...current, cardNumber: '', expiry: '', cvv: '' }))
      setOrder(placed)
      clearCart()
    } catch (error) {
      setFailure(describeFailure(error))
      const known = Object.fromEntries(
        Object.entries(error.fieldErrors ?? {}).filter(([field]) => FORM_FIELDS.includes(field)),
      )
      setFieldErrors(known)
    } finally {
      sending.current = false
      setSubmitting(false)
    }
  }

  return (
    <section className="checkout">
      <h1>Checkout</h1>

      <div className="checkout-layout">
        <form ref={formRef} className="checkout-form" onSubmit={handleSubmit} noValidate>
          <fieldset>
            <legend>Shipping</legend>
            <TextAreaField
              label="Shipping address"
              autoComplete="shipping street-address"
              maxLength={ADDRESS_MAX_LENGTH}
              value={values.shippingAddress}
              error={fieldErrors.shippingAddress}
              onChange={change('shippingAddress')}
            />
            <label className="checkbox-field">
              <input type="checkbox" checked={values.sameAsShipping} onChange={change('sameAsShipping')} />
              Billing address is the same as shipping
            </label>
            {!values.sameAsShipping && (
              <TextAreaField
                label="Billing address"
                autoComplete="billing street-address"
                maxLength={ADDRESS_MAX_LENGTH}
                value={values.billingAddress}
                error={fieldErrors.billingAddress}
                onChange={change('billingAddress')}
              />
            )}
            <FormField
              label="Tax ID"
              inputMode="numeric"
              autoComplete="off"
              maxLength={14}
              value={values.taxId}
              error={fieldErrors.taxId}
              onChange={change('taxId')}
            />
            <p className="checkout-hint">Required for your invoice: 10 or 11 digits. It is saved to your profile.</p>
          </fieldset>

          <fieldset>
            <legend>Payment</legend>
            <FormField
              label="Name on card"
              autoComplete="cc-name"
              value={values.cardHolder}
              error={fieldErrors.cardHolder}
              onChange={change('cardHolder')}
            />
            <FormField
              label="Card number"
              autoComplete="cc-number"
              inputMode="numeric"
              placeholder="1234 5678 9012 3456"
              value={values.cardNumber}
              error={fieldErrors.cardNumber}
              onChange={changeCardNumber}
            />
            <div className="checkout-row">
              <FormField
                label="Expiry date (MM/YY)"
                autoComplete="cc-exp"
                inputMode="numeric"
                placeholder="MM/YY"
                value={values.expiry}
                error={fieldErrors.expiry}
                onChange={changeExpiry}
              />
              <FormField
                label="CVV"
                autoComplete="cc-csc"
                inputMode="numeric"
                value={values.cvv}
                error={fieldErrors.cvv}
                onChange={changeCvv}
              />
            </div>
            <p className="checkout-hint">Only the card number goes to the bank. The expiry date and CVV are not stored.</p>
          </fieldset>

          <div aria-live="assertive">
            {failure && (
              <div className="checkout-failure" role="alert">
                <p>{failure.text}</p>
                {failure.backToCart && <Link to="/cart">Update your cart</Link>}
              </div>
            )}
          </div>

          <button type="submit" className="primary-button checkout-pay" disabled={submitting}>
            {submitting ? 'Processing payment…' : `Pay ${formatPrice(subtotal)}`}
          </button>
        </form>

        <aside className="cart-summary checkout-summary" aria-labelledby="checkout-summary-title">
          <h2 id="checkout-summary-title">Order summary</h2>
          <ul className="checkout-lines">
            {items.map((item) => (
              <li key={item.variantId}>
                <span>
                  {item.name}
                  <span className="checkout-line-variant">
                    {item.size} / {item.color} · {item.quantity} × {formatPrice(item.price)}
                  </span>
                </span>
                <span>{formatPrice(lineTotal(item))}</span>
              </li>
            ))}
          </ul>
          <p className="cart-summary-row">
            <span>Total ({count === 1 ? '1 item' : `${count} items`})</span>
            <strong aria-label="Order total">{formatPrice(subtotal)}</strong>
          </p>
          <Link to="/cart">Edit cart</Link>
        </aside>
      </div>
    </section>
  )
}

/** Turns a failed POST /api/orders into a message for the customer. */
function describeFailure(error) {
  switch (error.status) {
    case 402:
      return { text: `Payment not completed: ${error.message}. Your cart is kept, so you can try another card.` }
    case 409:
      return { text: `${error.message}. Lower the quantity or remove it from your cart.`, backToCart: true }
    case 404:
      return { text: `${error.message}. Remove it from your cart to continue.`, backToCart: true }
    case 400: {
      // Errors without a field on this form (for example about the cart lines) are shown here.
      const other = Object.entries(error.fieldErrors ?? {})
        .filter(([field]) => !FORM_FIELDS.includes(field))
        .map(([, message]) => message)
      return { text: other.length > 0 ? other.join(' ') : 'Some details are not valid. Check the marked fields.' }
    }
    case 403:
      return { text: 'This account cannot place orders.' }
    default:
      // No status: the request never got an answer (server down, no connection).
      if (!error.status) {
        return { text: 'Could not reach the server, so no order was placed. Check your connection and try again.' }
      }
      return { text: `Could not place the order: ${error.message}` }
  }
}

/** Like FormField, but multi-line, for addresses. */
function TextAreaField({ label, error, ...textareaProps }) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        rows={3}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        {...textareaProps}
      />
      {error && (
        <p id={errorId} className="form-error">
          {error}
        </p>
      )}
    </div>
  )
}
