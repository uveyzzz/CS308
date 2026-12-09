import { useState } from 'react'
import { clampQuantity } from '../utils/quantity'
import './quantity-input.css'

/**
 * − [ 2 ] + quantity control (SCRUM-51) for the product page and the cart.
 * The number can be typed as well as changed with the buttons. A typed number is applied when
 * the field is left or Enter is pressed (not on every keystroke, so the saved cart is not sent a
 * request per digit), and is corrected to 1..max: 0 becomes 1, more than the stock becomes the
 * stock. Escape or an empty field goes back to the current quantity.
 *
 * max: the stock; when it is not known, there is no upper limit here (the backend still checks).
 * name: optional, for the accessible names ("Quantity of Linen Shirt (M / White)").
 */
export default function QuantityInput({ value, max, onChange, name }) {
  // What the customer is typing; null while the field simply shows the quantity.
  const [draft, setDraft] = useState(null)
  const of = name ? ` of ${name}` : ''

  function apply() {
    if (draft === null) return
    const next = clampQuantity(draft, max)
    setDraft(null)
    if (next !== null && next !== value) onChange(next)
  }

  function step(next) {
    setDraft(null)
    onChange(next)
  }

  return (
    <div className="quantity">
      <button type="button" aria-label={`Decrease quantity${of}`} disabled={value <= 1} onClick={() => step(value - 1)}>
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={`Quantity${of}`}
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, '').slice(0, 4))}
        onFocus={(event) => event.target.select()}
        onBlur={apply}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            apply()
          } else if (event.key === 'Escape') {
            setDraft(null)
          }
        }}
      />
      <button
        type="button"
        aria-label={`Increase quantity${of}`}
        disabled={Number.isFinite(max) && value >= max}
        onClick={() => step(value + 1)}
      >
        +
      </button>
    </div>
  )
}
