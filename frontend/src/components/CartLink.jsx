import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useCart } from '../cart/cartContext'
import './cart-feedback.css'

/**
 * The cart button in the header, with the number of items in a badge (SCRUM-55). The badge
 * jumps briefly when items are added, so the customer sees where they went.
 */
export default function CartLink() {
  const { count } = useCart()
  // How many adds there have been since the page loaded; each one replays the jump. Worked out
  // while rendering (not in an effect), so the jump starts in the same frame as the new number.
  const [seen, setSeen] = useState(count)
  const [jumps, setJumps] = useState(0)
  if (count !== seen) {
    setSeen(count)
    if (count > seen) setJumps((n) => n + 1)
  }

  return (
    <NavLink to="/cart" className="cart-link" aria-label={`Cart (${count})`}>
      Cart
      <span key={jumps} className={`cart-count${jumps > 0 ? ' cart-count-jump' : ''}`} aria-hidden="true">
        {count}
      </span>
    </NavLink>
  )
}
